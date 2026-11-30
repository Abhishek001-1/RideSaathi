import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type { LangCode, OutputMode, Profile } from "../api/types";
import { LanguageGrid } from "../components/LanguageGrid";
import { Notice } from "../components/Notice";
import { OutputToggle } from "../components/OutputToggle";
import { SafeWordTest } from "../components/SafeWordTest";
import { VoiceEnroll } from "../components/VoiceEnroll";
import { getPosition } from "../hooks/useGeolocation";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import { useApp } from "../state/AppContext";
import { localeOf, nativeName, t } from "../utils/languages";

type Step = 0 | 1 | 2 | 3 | 4;
const LAST: Step = 4;

/** First launch: your language → driver language (from GPS) → trusted contact & safe word → output. */
export function Onboarding({ editing = false }: { editing?: boolean }) {
  const { profile, saveProfile, notify } = useApp();
  const navigate = useNavigate();
  const tts = useSpeechSynthesis();
  const [step, setStep] = useState<Step>(0);
  const [passenger, setPassenger] = useState<LangCode | null>(profile?.passenger_lang ?? null);
  const [driver, setDriver] = useState<LangCode | null>(profile?.driver_lang ?? null);
  const [city, setCity] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [contactName, setContactName] = useState(profile?.contact_name ?? "");
  const [contactPhone, setContactPhone] = useState(profile?.contact_phone ?? "");
  const [safeWord, setSafeWord] = useState(profile?.safe_word ?? "blue umbrella");
  const [variants, setVariants] = useState<string[]>(profile?.safe_word_variants ?? []);
  const [mode, setMode] = useState<OutputMode>(profile?.output_mode ?? "text");
  const [speakToDriver, setSpeakToDriver] = useState(profile?.speak_to_driver ?? false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const autoDetected = useRef(false);

  // Screens after the first are shown in the passenger's language.
  const uiLang: LangCode = passenger ?? "en";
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

  const phoneValid = /^[0-9+\-\s()]{0,20}$/.test(contactPhone);
  const canNext =
    (step === 0 && passenger) ||
    (step === 1 && driver && driver !== passenger) ||
    (step === 2 && safeWord.trim().length >= 2 && phoneValid) ||
    step === 3 ||
    step === 4;

  const buildProfile = (): Profile | null =>
    passenger && driver
      ? {
          passenger_lang: passenger,
          driver_lang: driver,
          output_mode: mode,
          safe_word: safeWord.trim(),
          safe_word_variants: variants,
          speak_to_driver: speakToDriver,
          contact_name: contactName.trim(),
          contact_phone: contactPhone.trim(),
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
        {[0, 1, 2, 3, 4].map((i) => (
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
          <LanguageGrid value={passenger} onChange={setPassenger} />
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
          <LanguageGrid value={driver} onChange={setDriver} exclude={passenger ?? undefined} />
          {!locating && (
            <button type="button" className="link" onClick={() => void detect()}>
              📍 {ui("useMyLocation")}
            </button>
          )}
          {missingDriverVoice && <Notice tone="warn">{ui("noVoiceWarn", { lang: nativeName(driver) })}</Notice>}
        </section>
      )}

      {step === 2 && passenger && driver && (
        <section className="form">
          <h1>{ui("safety")}</h1>
          <p className="muted">{ui("safetyHint")}</p>
          <label>
            {ui("contactName")}
            <input value={contactName} onChange={(e) => setContactName(e.target.value)} maxLength={80} placeholder="e.g. Asha" />
          </label>
          <label>
            {ui("phone")}
            <input
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              inputMode="tel"
              maxLength={20}
              placeholder="+91 98xxxxxxxx"
              aria-invalid={!phoneValid}
            />
          </label>
          <label>
            {ui("safeWord")}
            <input
              value={safeWord}
              onChange={(e) => {
                setSafeWord(e.target.value);
                setVariants([]); // Recorded variants belong to the old word.
              }}
              maxLength={80}
            />
          </label>
          <SafeWordTest
            key={safeWord.trim()}
            safeWord={safeWord}
            passengerLang={passenger}
            driverLang={driver}
            variants={variants}
            onChange={setVariants}
          />
          {!contactPhone && <Notice tone="warn">{ui("noContactWarn")}</Notice>}
          <div className="row-between">
            <button type="button" className="btn btn-small" disabled={testing || !phoneValid} onClick={() => void sendTestAlert()}>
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

      {step === 3 && passenger && (
        <section className="form">
          <h1>{ui("yourVoice")}</h1>
          <VoiceEnroll lang={passenger} />
        </section>
      )}

      {step === 4 && (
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
