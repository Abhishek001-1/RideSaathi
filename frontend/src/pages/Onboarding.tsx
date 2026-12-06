import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type { LangCode, OutputMode, Profile } from "../api/types";
import { ContactsEditor, cleanContacts, contactErrors } from "../components/ContactsEditor";
import { LanguageGrid } from "../components/LanguageGrid";
import { Notice } from "../components/Notice";
import { OutputToggle } from "../components/OutputToggle";
import { SafeWordTest } from "../components/SafeWordTest";
import { VoiceEnroll } from "../components/VoiceEnroll";
import { getPosition } from "../hooks/useGeolocation";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import { useApp } from "../state/AppContext";
import {
  ENGLISH_SCREENS_HINT,
  ENGLISH_SCREENS_LABEL,
  OTHER,
  applyDocumentLanguage,
  localeOf,
  nativeName,
  safeWordStrong,
  setEnglishScreens,
  t,
} from "../utils/languages";
import { normalizePhone } from "../utils/phone";

type Step = 0 | 1 | 2 | 3 | 4 | 5;
const LAST: Step = 5;

/** First launch: your language → driver language (from GPS) → about you → trusted contacts & safe word → voice → output. */
export function Onboarding({ editing = false }: { editing?: boolean }) {
  const { profile, saveProfile, notify } = useApp();
  const navigate = useNavigate();
  const tts = useSpeechSynthesis();
  const [step, setStep] = useState<Step>(0);
  const [passenger, setPassenger] = useState<LangCode | null>(profile?.passenger_lang ?? null);
  const [driver, setDriver] = useState<LangCode | null>(profile?.driver_lang ?? null);
  const [passengerLangName, setPassengerLangName] = useState(profile?.passenger_lang_name ?? "");
  const [driverLangName, setDriverLangName] = useState(profile?.driver_lang_name ?? "");
  const [city, setCity] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [name, setName] = useState(profile?.passenger_name ?? "");
  const [phone, setPhone] = useState(profile?.passenger_phone ?? "");
  // Start with one empty row so the first contact is easy to add.
  const [contacts, setContacts] = useState(profile?.contacts?.length ? profile.contacts : [{ name: "", phone: "" }]);
  const [safeWord, setSafeWord] = useState(profile?.safe_word ?? "blue umbrella");
  const [variants, setVariants] = useState<string[]>(profile?.safe_word_variants ?? []);
  const [mode, setMode] = useState<OutputMode>(profile?.output_mode ?? "text");
  const [speakToDriver, setSpeakToDriver] = useState(profile?.speak_to_driver ?? false);
  const [englishScreens, setEnglishScreensChoice] = useState(profile?.english_screens ?? false);
  const wantsEnglish = englishScreens && passenger !== "en";
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const autoDetected = useRef(false);

  // Screens follow the choice right away (child components read it through t()).
  setEnglishScreens(wantsEnglish);
  const savedEnglish = profile?.english_screens ?? false;
  useEffect(() => () => setEnglishScreens(savedEnglish), [savedEnglish]);

  // Show the language just picked (e.g. Urdu, right to left) before the profile is saved.
  useEffect(
    () => applyDocumentLanguage(passenger ?? profile?.passenger_lang),
    [passenger, profile?.passenger_lang, wantsEnglish],
  );

  // Screens after the first are shown in the passenger's language, or English if they asked for it.
  const uiLang: LangCode = !passenger || wantsEnglish ? "en" : passenger;
  const ui = (key: Parameters<typeof t>[0], vars?: Record<string, string>) => t(key, uiLang, vars);

  /** Read GPS and pre-select the driver's language from the nearest city. */
  const detect = useCallback(async () => {
    setLocating(true);
    try {
      const pos = await getPosition();
      if (!pos) return;
      const loc = await api.locale(pos.lat, pos.lng);
      setCity(loc.city);
      if (loc.driver_lang && loc.driver_lang !== passenger) setDriver(loc.driver_lang);
    } catch {
      /* the passenger picks by hand */
    } finally {
      setLocating(false);
    }
  }, [passenger]);

  // Step 2: detect automatically once on first launch.
  useEffect(() => {
    if (step !== 1 || driver || autoDetected.current) return;
    autoDetected.current = true;
    void detect();
  }, [step, driver, detect]);

  const ownPhone = normalizePhone(phone);
  const aboutValid = name.trim().length > 0 && !!ownPhone;
  const contactsValid = contactErrors(contacts, phone).every((e) => e === null);
  const savedContacts = cleanContacts(contacts);
  const canNext =
    (step === 0 && passenger && (passenger !== OTHER || passengerLangName.trim())) ||
    (step === 1 && driver && driver !== passenger && (driver !== OTHER || driverLangName.trim())) ||
    (step === 2 && aboutValid) ||
    (step === 3 && safeWordStrong(safeWord) && contactsValid) ||
    step === 4 ||
    step === 5;

  const buildProfile = (): Profile | null =>
    passenger && driver
      ? {
          passenger_lang: passenger,
          driver_lang: driver,
          passenger_lang_name: passenger === OTHER ? passengerLangName.trim() : "",
          driver_lang_name: driver === OTHER ? driverLangName.trim() : "",
          output_mode: mode,
          safe_word: safeWord.trim(),
          safe_word_variants: variants,
          speak_to_driver: speakToDriver,
          english_screens: wantsEnglish,
          passenger_name: name.trim(),
          passenger_phone: ownPhone ?? "",
          contacts: savedContacts,
          contact_name: savedContacts[0]?.name ?? "",
          contact_phone: savedContacts[0]?.phone ?? "",
        }
      : null;

  const finish = async () => {
    const p = buildProfile();
    if (!p) return;
    setSaving(true);
    await saveProfile(p);
    setSaving(false);
    notify(editing ? "Settings saved" : "You're all set");
    navigate("/");
  };

  /** Save the contact first (the server reads it), then log a test alert. */
  const sendTestAlert = async () => {
    const p = buildProfile();
    if (!p) return;
    setTesting(true);
    try {
      await saveProfile(p);
      const pos = await getPosition(5000);
      await api.raiseSos({ trigger: "test", lat: pos?.lat, lng: pos?.lng });
      notify(ui("testAlertSent"));
    } catch {
      notify("Couldn't send the test alert. Check your connection.", "error");
    } finally {
      setTesting(false);
    }
  };

  const missingDriverVoice = driver && tts.voicesReady && !tts.hasVoiceFor(localeOf(driver));

  return (
    <main className="page onboarding">
      <div className="steps" aria-label={`Step ${step + 1} of ${LAST + 1}`}>
        {Array.from({ length: LAST + 1 }, (_, i) => (
          <span key={i} className={i <= step ? "on" : ""} />
        ))}
      </div>

      {step === 0 && (
        <section>
          <div className="welcome">
            <img src="/favicon.svg" alt="" width={44} height={44} />
            <div>
              <div className="welcome-name">RideSaathi</div>
              <div className="muted small">Speak your language. Your driver hears theirs.</div>
            </div>
          </div>
          <h1>{ui("yourLanguage")}</h1>
          <p className="muted">{ui("yourLanguageHint")}</p>
          {/* Above the list, so people see it before they pick: speak your language, read English. */}
          {passenger !== "en" && (
            <label className="check english-screens">
              <input type="checkbox" checked={englishScreens} onChange={(e) => setEnglishScreensChoice(e.target.checked)} />
              <span>
                {ENGLISH_SCREENS_LABEL}
                <span className="muted small block">{ENGLISH_SCREENS_HINT}</span>
              </span>
            </label>
          )}
          <LanguageGrid value={passenger} onChange={setPassenger} otherName={passengerLangName} onOtherName={setPassengerLangName} />
        </section>
      )}

      {step === 1 && (
        <section>
          <h1>{ui("driverLanguage")}</h1>
          <p className="muted">
            {locating
              ? ui("findingCity")
              : city && driver
                ? ui("nearCity", { city, lang: nativeName(driver) })
                : ui("pickDriverLang")}
          </p>
          <LanguageGrid
            value={driver}
            onChange={setDriver}
            exclude={passenger ?? undefined}
            otherName={driverLangName}
            onOtherName={setDriverLangName}
          />
          {!locating && (
            <button type="button" className="link" onClick={() => void detect()}>
              📍 {ui("useMyLocation")}
            </button>
          )}
          {missingDriverVoice && <Notice tone="warn">{ui("noVoiceWarn", { lang: nativeName(driver) })}</Notice>}
        </section>
      )}

      {step === 2 && (
        <section className="form">
          <h1>{ui("aboutYou")}</h1>
          <p className="muted">{ui("aboutYouHint")}</p>
          <label>
            {ui("yourName")}
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" placeholder="e.g. Aniket" />
          </label>
          <label>
            {ui("yourPhone")}
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              inputMode="tel"
              autoComplete="tel"
              maxLength={20}
              placeholder="+91 98765 43210"
              aria-invalid={phone.trim() !== "" && !ownPhone}
            />
          </label>
          {phone.trim() !== "" && !ownPhone && <span className="field-error">{ui("invalidPhone")}</span>}
        </section>
      )}

      {step === 3 && passenger && driver && (
        <section className="form">
          <h1>{ui("safety")}</h1>
          <p className="muted">{ui("safetyHint")}</p>
          <h2 className="section-title">{ui("trustedContacts")}</h2>
          <ContactsEditor contacts={contacts} onChange={setContacts} lang={uiLang} passengerPhone={phone} />
          <label>
            {ui("safeWord")}
            <input
              value={safeWord}
              onChange={(e) => {
                setSafeWord(e.target.value);
                setVariants([]); // Recorded variants belong to the old word.
              }}
              maxLength={80}
              aria-invalid={!safeWordStrong(safeWord)}
            />
          </label>
          <span className={safeWordStrong(safeWord) ? "muted small" : "field-error"}>{ui("safeWordTwoWords")}</span>
          <SafeWordTest
            key={safeWord.trim()}
            safeWord={safeWord}
            passengerLang={passenger}
            driverLang={driver}
            variants={variants}
            onChange={setVariants}
          />
          {savedContacts.length === 0 && <Notice tone="warn">{ui("noContactWarn")}</Notice>}
          <div className="row-between">
            <button type="button" className="btn btn-small" disabled={testing || !contactsValid} onClick={() => void sendTestAlert()}>
              🛡 {ui("sendTestAlert")}
            </button>
            {editing && (
              <Link to="/sos" className="link small">
                SOS log
              </Link>
            )}
          </div>
        </section>
      )}

      {step === 4 && passenger && (
        <section className="form">
          <h1>{ui("yourVoice")}</h1>
          <VoiceEnroll lang={passenger} />
        </section>
      )}

      {step === 5 && (
        <section className="form">
          <h1>{ui("howTalk")}</h1>
          <OutputToggle value={mode} onChange={setMode} lang={uiLang} />
          <p className="muted">{mode === "voice" ? ui("voiceModeHint") : ui("textModeHint")}</p>
          {mode === "text" && (
            <label className="check">
              <input type="checkbox" checked={speakToDriver} onChange={(e) => setSpeakToDriver(e.target.checked)} />
              <span>🔊 {ui("speakToDriverOpt")}</span>
            </label>
          )}
          <p className="muted small">{ui("switchAnytime")}</p>
        </section>
      )}

      <div className="footer-actions">
        {step > 0 && (
          <button type="button" className="btn" onClick={() => setStep((s) => (s - 1) as Step)}>
            {ui("back")}
          </button>
        )}
        {step < LAST ? (
          <button type="button" className="btn btn-primary" disabled={!canNext} onClick={() => setStep((s) => (s + 1) as Step)}>
            {ui("next")}
          </button>
        ) : (
          <button type="button" className="btn btn-primary" disabled={saving} onClick={finish}>
            {editing ? ui("save") : ui("start")}
          </button>
        )}
      </div>
    </main>
  );
}
