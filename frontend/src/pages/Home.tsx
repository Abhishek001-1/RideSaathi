import { useCallback, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError, api } from "../api/client";
import type { TranslateResult } from "../api/types";
import { DriverCard } from "../components/DriverCard";
import { MicButton } from "../components/MicButton";
import { Notice } from "../components/Notice";
import { TopBar } from "../components/TopBar";
import { useAudioRecorder } from "../hooks/useAudioRecorder";
import { useSpeechRecognition, type Utterance } from "../hooks/useSpeechRecognition";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import { useApp } from "../state/AppContext";
import { localeOf, nativeName, t } from "../utils/languages";
import { KEYS, storage } from "../utils/storage";

interface Pending {
  said: string;
  result: TranslateResult | null;
  error: string | null;
}

/** Destination flow: speak → "You said / Driver will hear" → Speak → Driver Card → ride. */
export function Home() {
  const { profile, status, apiReachable, notify } = useApp();
  const navigate = useNavigate();
  const tts = useSpeechSynthesis();
  const recorder = useAudioRecorder();
  const [pending, setPending] = useState<Pending | null>(null);
  const [translating, setTranslating] = useState(false);
  const [typed, setTyped] = useState("");
  const [card, setCard] = useState<{ text: string; rideId: string } | null>(null);
  const [starting, setStarting] = useState(false);

  const p = profile!;
  const passengerLocale = localeOf(p.passenger_lang);
  const driverLocale = localeOf(p.driver_lang);

  const translateDestination = useCallback(
    async (text: string) => {
      setTranslating(true);
      try {
        const result = await api.translate({
          text,
          source_lang: p.passenger_lang,
          target_lang: p.driver_lang,
          context: "destination",
        });
        setPending({ said: text, result, error: result.unclear ? "Couldn't understand clearly. Please say it again." : null });
      } catch (e) {
        setPending({ said: text, result: null, error: e instanceof ApiError ? e.message : "No connection." });
      } finally {
        setTranslating(false);
      }
    },
    [p.driver_lang, p.passenger_lang],
  );

  const onUtterance = useCallback(
    (u: Utterance) => {
      stt.stop();
      if (u.confidence > 0 && u.confidence < 0.45) {
        setPending({ said: u.text, result: null, error: "Couldn't hear clearly. Please say it again." });
        return;
      }
      void translateDestination(u.text);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [translateDestination],
  );

  const stt = useSpeechRecognition({ locale: passengerLocale, onUtterance });

  const toggleMic = async () => {
    if (stt.supported) {
      if (stt.listening) stt.stop();
      else {
        setPending(null);
        stt.start();
      }
      return;
    }
    // Fallback: record and use server speech-to-text.
    if (recorder.recording) {
      const blob = await recorder.stop();
      if (!blob) return;
      try {
        const r = await api.stt(blob, p.passenger_lang);
        if (r.text) void translateDestination(r.text);
        else setPending({ said: "", result: null, error: "Couldn't hear clearly. Please say it again." });
      } catch (e) {
        notify(e instanceof ApiError ? e.message : "Speech service unreachable.", "error");
      }
    } else {
      setPending(null);
      await recorder.start();
    }
  };

  const speakToDriver = async () => {
    const translation = pending?.result?.translation;
    if (!pending || !translation) return;
    setStarting(true);
    try {
      const ride = await api.createRide({
        passenger_lang: p.passenger_lang,
        driver_lang: p.driver_lang,
        output_mode: p.output_mode,
        destination_text: pending.said,
        destination_translation: translation,
      });
      await api.postMessage(ride.id, {
        speaker: "passenger",
        kind: "destination",
        text: pending.said,
        lang: p.passenger_lang,
        translation,
      });
      storage.set(KEYS.lastDriverCard, { text: translation, lang: p.driver_lang });
      const { hasVoice } = tts.speak(translation, driverLocale);
      if (!hasVoice) notify(`No ${nativeName(p.driver_lang)} voice on this device. Show the screen to the driver.`, "warn");
      setCard({ text: translation, rideId: ride.id });
    } catch (e) {
      notify(e instanceof ApiError ? e.message : "No connection. Showing the card offline.", "error");
      // Offline: still show the card so the passenger can show the driver.
      setCard({ text: translation, rideId: "" });
    } finally {
      setStarting(false);
    }
  };

  const startDemo = async () => {
    try {
      const script = await api.demoScript();
      const ride = await api.createRide({
        passenger_lang: script.passenger_lang,
        driver_lang: script.driver_lang,
        output_mode: p.output_mode,
        destination_text: script.destination,
        is_demo: true,
      });
      navigate(`/ride/${ride.id}?demo=1`);
    } catch {
      notify("Demo needs the RideSaathi server. Is it running?", "error");
    }
  };

  const startWithoutDestination = async () => {
    try {
      const ride = await api.createRide({
        passenger_lang: p.passenger_lang,
        driver_lang: p.driver_lang,
        output_mode: p.output_mode,
      });
      navigate(`/ride/${ride.id}`);
    } catch {
      notify("Can't start a ride offline. Quick phrases still work on the last Driver Card.", "error");
    }
  };

  const lastCard = storage.get<{ text: string; lang: string } | null>(KEYS.lastDriverCard, null);
  const listening = stt.listening || recorder.recording;
  const micAvailable = stt.supported || (recorder.supported && status?.stt_enabled);

  if (card) {
    return (
      <DriverCard
        text={card.text}
        lang={p.driver_lang}
        subtitle={pending?.said}
        onReplay={() => tts.speak(card.text, driverLocale)}
        onClose={() => {
          tts.cancel();
          if (card.rideId) navigate(`/ride/${card.rideId}`);
          else setCard(null);
        }}
        closeLabel={card.rideId ? "Start conversation" : "Close"}
      />
    );
  }

  return (
    <main className="page home">
      <TopBar
        right={
          <>
            <Link to="/history" className="link">History</Link>
            <Link to="/sos" className="link">SOS log</Link>
            <Link to="/settings" className="link" aria-label="Settings">⚙︎</Link>
          </>
        }
      />

      {!apiReachable && (
        <Notice tone="error">
          Offline. Showing your last Driver Card. Quick phrases need one ride started online.
        </Notice>
      )}
      {status?.notices.map((n) => (
        <Notice key={n} tone="warn">
          {n}
        </Notice>
      ))}

      <div className="pair">
        <span lang={p.passenger_lang}>{nativeName(p.passenger_lang)}</span>
        <span aria-hidden="true">⇄</span>
        <span lang={p.driver_lang}>{nativeName(p.driver_lang)}</span>
      </div>

      <section className="hero">
        <MicButton
          active={listening}
          onClick={toggleMic}
          label={t("tapToSpeak", p.passenger_lang)}
          disabled={!micAvailable || translating}
        />
        <p className="hero-hint" lang={p.passenger_lang}>
          {translating ? "…" : listening ? `${t("listening", p.passenger_lang)}…` : t("tapToSpeak", p.passenger_lang)}
        </p>
        {stt.interim && <p className="interim">{stt.interim}</p>}
        {stt.error === "not-allowed" && <Notice tone="error">Microphone permission is blocked. Allow it in the browser, or type below.</Notice>}
        {!micAvailable && <Notice tone="warn">Voice input isn't supported in this browser. Use Chrome or Edge, or type below.</Notice>}
        {recorder.error && <Notice tone="error">{recorder.error}</Notice>}
      </section>

      <form
        className="type-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (typed.trim()) void translateDestination(typed.trim());
        }}
      >
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="…or type: Take me to MG Road metro"
          maxLength={300}
          lang={p.passenger_lang}
        />
        <button type="submit" className="btn" disabled={!typed.trim() || translating}>
          Go
        </button>
      </form>

      {pending && (
        <section className="confirm">
          <div className="confirm-line">
            <span className="label">{t("youSaid", p.passenger_lang)}</span>
            <span lang={p.passenger_lang}>{pending.said || "—"}</span>
          </div>
          {pending.result?.translation ? (
            <div className={`confirm-line big ${pending.result.low_confidence ? "amber" : ""}`}>
              <span className="label">{t("driverHears", p.passenger_lang)}</span>
              <span lang={p.driver_lang}>{pending.result.translation}</span>
            </div>
          ) : (
            <Notice tone="warn">
              {pending.error ??
                pending.result?.notice ??
                "Couldn't translate this. Try: \"Take me to <place>\" or \"Mujhe <place> jaana hai\"."}
            </Notice>
          )}
          {pending.result?.notice && pending.result.translation && <Notice tone="warn">{pending.result.notice}</Notice>}
          <div className="row">
            <button
              type="button"
              className="btn btn-primary"
              disabled={!pending.result?.translation || starting}
              onClick={speakToDriver}
            >
              🔊 {t("speak", p.passenger_lang)}
            </button>
            <button type="button" className="btn" onClick={() => { setPending(null); void toggleMic(); }}>
              🎙 {t("sayAgain", p.passenger_lang)}
            </button>
          </div>
        </section>
      )}

      <section className="home-actions">
        <button type="button" className="btn btn-outline" onClick={startWithoutDestination}>
          💬 Start conversation without destination
        </button>
        <button type="button" className="btn btn-outline" onClick={startDemo}>
          ▶ Demo ride (Hindi passenger ⇄ Kannada driver)
        </button>
        {lastCard && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setCard({ text: lastCard.text, rideId: "" })}
          >
            Show last Driver Card
          </button>
        )}
      </section>
    </main>
  );
}
