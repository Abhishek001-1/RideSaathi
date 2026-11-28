import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type { LangCode, OutputMode, Profile } from "../api/types";
import { LanguageGrid } from "../components/LanguageGrid";
import { Notice } from "../components/Notice";
import { OutputToggle } from "../components/OutputToggle";
import { getPosition } from "../hooks/useGeolocation";
import { useApp } from "../state/AppContext";
import { nativeName } from "../utils/languages";

type Step = 0 | 1 | 2 | 3;

/** First launch: your language → driver language (from GPS) → trusted contact & safe word → output. */
export function Onboarding({ editing = false }: { editing?: boolean }) {
  const { profile, saveProfile, notify } = useApp();
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>(0);
  const [passenger, setPassenger] = useState<LangCode | null>(profile?.passenger_lang ?? null);
  const [driver, setDriver] = useState<LangCode | null>(profile?.driver_lang ?? null);
  const [city, setCity] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [contactName, setContactName] = useState(profile?.contact_name ?? "");
  const [contactPhone, setContactPhone] = useState(profile?.contact_phone ?? "");
  const [safeWord, setSafeWord] = useState(profile?.safe_word ?? "blue umbrella");
  const [mode, setMode] = useState<OutputMode>(profile?.output_mode ?? "text");
  const [saving, setSaving] = useState(false);

  // Step 2: read GPS and pre-select the driver's language.
  useEffect(() => {
    if (step !== 1 || driver) return;
    let cancelled = false;
    setLocating(true);
    getPosition()
      .then(async (pos) => {
        if (!pos || cancelled) return;
        const loc = await api.locale(pos.lat, pos.lng);
        if (cancelled) return;
        setCity(loc.city);
        if (loc.driver_lang && loc.driver_lang !== passenger) setDriver(loc.driver_lang);
      })
      .catch(() => undefined)
      .finally(() => !cancelled && setLocating(false));
    return () => {
      cancelled = true;
    };
  }, [step, driver, passenger]);

  const phoneValid = /^[0-9+\-\s()]{0,20}$/.test(contactPhone);
  const canNext =
    (step === 0 && passenger) ||
    (step === 1 && driver && driver !== passenger) ||
    (step === 2 && safeWord.trim().length >= 2 && phoneValid) ||
    step === 3;

  const finish = async () => {
    if (!passenger || !driver) return;
    setSaving(true);
    const p: Profile = {
      passenger_lang: passenger,
      driver_lang: driver,
      output_mode: mode,
      safe_word: safeWord.trim(),
      contact_name: contactName.trim(),
      contact_phone: contactPhone.trim(),
    };
    await saveProfile(p);
    setSaving(false);
    notify(editing ? "Settings saved" : "You're all set");
    navigate("/");
  };

  return (
    <main className="page onboarding">
      <div className="steps" aria-label={`Step ${step + 1} of 4`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={i <= step ? "on" : ""} />
        ))}
      </div>

      {step === 0 && (
        <section>
          <h1>Your language</h1>
          <p className="muted">The language you speak and read.</p>
          <LanguageGrid value={passenger} onChange={setPassenger} />
        </section>
      )}

      {step === 1 && (
        <section>
          <h1>Driver's language</h1>
          <p className="muted">
            {locating
              ? "Finding your city…"
              : city
                ? `You're near ${city}. We picked ${driver ? nativeName(driver) : "the local language"}. Change it if needed.`
                : "Pick the language drivers speak where you are."}
          </p>
          <LanguageGrid value={driver} onChange={setDriver} exclude={passenger ?? undefined} />
        </section>
      )}

      {step === 2 && (
        <section className="form">
          <h1>Safety</h1>
          <p className="muted">
            If you feel unsafe, say your safe word or hold the shield for 2 seconds. We quietly share your live
            location with this person. The safe word is never translated to the driver.
          </p>
          <label>
            Trusted contact name
            <input value={contactName} onChange={(e) => setContactName(e.target.value)} maxLength={80} placeholder="e.g. Asha" />
          </label>
          <label>
            Phone number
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
            Safe word
            <input value={safeWord} onChange={(e) => setSafeWord(e.target.value)} maxLength={80} />
          </label>
          {!contactPhone && <Notice tone="warn">Without a contact, SOS alerts are only saved in the SOS log.</Notice>}
        </section>
      )}

      {step === 3 && (
        <section>
          <h1>How should we talk to you?</h1>
          <OutputToggle value={mode} onChange={setMode} />
          <p className="muted">
            {mode === "voice"
              ? "Voice: translations are spoken. Use earphones so the driver's translation plays privately."
              : "Text: read translations on screen. Tap ▶ on any message to play it aloud."}
          </p>
          <p className="muted small">You can switch any time during a ride.</p>
        </section>
      )}

      <div className="footer-actions">
        {step > 0 && (
          <button type="button" className="btn" onClick={() => setStep((s) => (s - 1) as Step)}>
            Back
          </button>
        )}
        {step < 3 ? (
          <button type="button" className="btn btn-primary" disabled={!canNext} onClick={() => setStep((s) => (s + 1) as Step)}>
            Next
          </button>
        ) : (
          <button type="button" className="btn btn-primary" disabled={saving} onClick={finish}>
            {editing ? "Save" : "Start"}
          </button>
        )}
      </div>
    </main>
  );
}
