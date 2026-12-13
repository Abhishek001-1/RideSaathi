import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ApiError, NetworkError, api } from "../api/client";
import type { LangCode, QuickPhrase, TranslateResult } from "../api/types";
import { ActiveAlertBanner } from "../components/ActiveAlertBanner";
import { DriverCard } from "../components/DriverCard";
import { Icon } from "../components/Icon";
import { LanguageGrid } from "../components/LanguageGrid";
import { MicButton } from "../components/MicButton";
import { Notice } from "../components/Notice";
import { Sheet } from "../components/Sheet";
import { TopBar } from "../components/TopBar";
import { useAudioRecorder } from "../hooks/useAudioRecorder";
import { useOnline } from "../hooks/useOnline";
import { useSpeechRecognition, type Utterance } from "../hooks/useSpeechRecognition";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import { canTranslateOffline, translateOffline } from "../offline";
import { LOCAL_SEQ_START, createLocalRide, makeLocalMessage } from "../offline/localRides";
import { useApp } from "../state/AppContext";
import { isStartRide } from "../utils/guide";
import { localeOf, nativeName, t } from "../utils/languages";
import { KEYS, storage } from "../utils/storage";

interface Pending {
  said: string;
  result: TranslateResult | null;
  error: string | null;
}

interface Card {
  text: string;
  rideId: string;
  subtitle?: string;
}

/** Destination flow: speak → "You said / Driver will hear" → Speak → Driver Card → ride. */
export function Home() {
  const { profile, saveProfile, status, apiReachable, notify } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const online = useOnline();
  const tts = useSpeechSynthesis();
  const recorder = useAudioRecorder();
  const [pending, setPending] = useState<Pending | null>(null);
  const [translating, setTranslating] = useState(false);
  const [typed, setTyped] = useState("");
  const [card, setCard] = useState<Card | null>(null);
  const [starting, setStarting] = useState(false);
  const [pickDriverLang, setPickDriverLang] = useState(false);
  /** The mic button was tapped: the next sentence is the destination. Otherwise the microphone
   *  only listens for "start ride". */
  const [capturing, setCapturing] = useState(false);
  const capturingRef = useRef(false);
  capturingRef.current = capturing;
  const startingRide = useRef(false);

  const p = profile!;
  const ui = (key: Parameters<typeof t>[0], vars?: Record<string, string>) => t(key, p.passenger_lang, vars);
  const passengerLocale = localeOf(p.passenger_lang);
  const driverLocale = localeOf(p.driver_lang);
  const offline = !online || !apiReachable;
  const phraseScreen = p.english_screens ? "en" : undefined;
  const phraseKey = KEYS.phrases(p.passenger_lang, p.driver_lang, phraseScreen);
  const [phrases, setPhrases] = useState<QuickPhrase[]>(() => storage.get<QuickPhrase[]>(phraseKey, []));

  // Cache quick phrases now, so they work offline even before the first ride.
  useEffect(() => {
    setPhrases(storage.get<QuickPhrase[]>(phraseKey, []));
    if (offline) return;
    api
      .phrases(p.passenger_lang, p.driver_lang, phraseScreen)
      .then((fresh) => {
        setPhrases(fresh);
        storage.set(phraseKey, fresh);
      })
      .catch(() => undefined);
  }, [offline, p.driver_lang, p.passenger_lang, phraseScreen, phraseKey]);

  const translateDestination = useCallback(
    async (text: string) => {
      setTranslating(true);
      try {
        const result = await api.translate({
          text,
          source_lang: p.passenger_lang,
          target_lang: p.driver_lang,
          source_name: p.passenger_lang_name,
          target_name: p.driver_lang_name,
          context: "destination",
        });
        setPending({ said: text, result, error: result.unclear ? t("couldntHear", p.passenger_lang) : null });
      } catch (e) {
        // No internet: translate on the device if the offline model is downloaded.
        if (!(e instanceof ApiError) && (await canTranslateOffline(p.passenger_lang, p.driver_lang))) {
          try {
            const result = await translateOffline(text, p.passenger_lang, p.driver_lang);
            setPending({ said: text, result, error: result.unclear ? t("couldntHear", p.passenger_lang) : null });
            return;
          } catch {
            /* fall through to the no-connection message */
          }
        }
        setPending({ said: text, result: null, error: e instanceof ApiError ? e.message : t("noConnection", p.passenger_lang) });
      } finally {
        setTranslating(false);
      }
    },
    [p.driver_lang, p.passenger_lang],
  );

  const onUtterance = useCallback(
    (u: Utterance) => {
      // "Start ride", said any time on this screen: straight to the ride's translation screen.
      if (isStartRide(u.text)) {
        setCapturing(false);
        void startRideRef.current();
        return;
      }
      if (!capturingRef.current) return;
      setCapturing(false);
      if (u.confidence > 0 && u.confidence < 0.45) {
        setPending({ said: u.text, result: null, error: t("couldntHear", p.passenger_lang) });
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
      if (capturing) setCapturing(false);
      else {
        setPending(null);
        // A fresh sentence: nothing heard before the tap counts.
        stt.stop();
        stt.start();
        setCapturing(true);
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
        else setPending({ said: "", result: null, error: t("couldntHear", p.passenger_lang) });
      } catch (e) {
        notify(e instanceof ApiError ? e.message : "Speech service unreachable.", "error");
      }
    } else {
      setPending(null);
      await recorder.start();
    }
  };

  const rideFields = () => ({
    passenger_lang: p.passenger_lang,
    driver_lang: p.driver_lang,
    passenger_lang_name: p.passenger_lang_name,
    driver_lang_name: p.driver_lang_name,
    output_mode: p.output_mode,
  });

  const speakToDriver = async () => {
    const translation = pending?.result?.translation;
    if (!pending || !translation) return;
    setStarting(true);
    const { hasVoice } = tts.speak(translation, driverLocale);
    if (!hasVoice) notify(ui("noVoiceToast", { lang: nativeName(p.driver_lang) }), "warn");
    const destination = { destination_text: pending.said, destination_translation: translation };
    let rideId: string;
    try {
      if (offline) throw new NetworkError("offline");
      const ride = await api.createRide({ ...rideFields(), ...destination });
      await api.postMessage(ride.id, {
        speaker: "passenger",
        kind: "destination",
        text: pending.said,
        lang: p.passenger_lang,
        translation,
      });
      rideId = ride.id;
    } catch (e) {
      if (e instanceof ApiError) notify(e.message, "error");
      // No server: the ride carries on with this phone only.
      const r = pending.result;
      rideId = createLocalRide({ ...rideFields(), ...destination }, [
        makeLocalMessage(LOCAL_SEQ_START, {
          speaker: "passenger",
          kind: "destination",
          phrase_key: null,
          original_text: pending.said,
          source_lang: p.passenger_lang,
          translation,
          target_lang: p.driver_lang,
          provider: r?.provider ?? "offline-cache",
          confidence: r?.confidence ?? 1,
          low_confidence: r?.low_confidence ?? false,
        }),
      ]).id;
    } finally {
      setStarting(false);
    }
    setCard({ text: translation, rideId, subtitle: pending.said });
  };

  /** Offline quick phrase: full-screen card in the driver's script, spoken aloud. */
  const showPhrase = (phrase: QuickPhrase) => {
    tts.speak(phrase.text, driverLocale);
    setCard({ text: phrase.text, rideId: "", subtitle: phrase.passenger_text });
  };

  const startWithoutDestination = async () => {
    if (startingRide.current) return;
    startingRide.current = true;
    tts.cancel();
    try {
      if (offline) throw new NetworkError("offline");
      const ride = await api.createRide(rideFields());
      navigate(`/ride/${ride.id}`);
    } catch (e) {
      // A server error isn't "offline": show what the server said.
      if (e instanceof ApiError) notify(e.message, "error");
      // No server: start the ride on this phone only.
      else navigate(`/ride/${createLocalRide(rideFields()).id}`);
    } finally {
      startingRide.current = false;
    }
  };
  const startRideRef = useRef(startWithoutDestination);
  startRideRef.current = startWithoutDestination;

  // Hands-free: listen for "start ride" whenever this screen is up (not over the driver card,
  // and not while our own voice is speaking to the driver).
  const { start: sttStart, stop: sttStop, supported: sttSupported } = stt;
  const handsFree = sttSupported && !card && !tts.speaking && stt.error !== "not-allowed";
  useEffect(() => {
    if (handsFree) sttStart();
    else sttStop();
  }, [handsFree, sttStart, sttStop]);

  // "Start ride" said at the end of setup.
  useEffect(() => {
    if (!(location.state as { startRide?: boolean } | null)?.startRide) return;
    navigate(location.pathname, { replace: true, state: null });
    void startWithoutDestination();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changeDriverLang = async (code: LangCode) => {
    setPickDriverLang(false);
    setPending(null);
    await saveProfile({ ...p, driver_lang: code });
    if (code !== p.driver_lang && (p.safe_word_variants ?? []).length > 0) {
      notify(ui("safeWordRetest", { lang: nativeName(code) }), "warn");
    }
  };

  const listening = (stt.listening && capturing) || recorder.recording;
  const micAvailable = stt.supported || (recorder.supported && status?.stt_enabled);

  if (card) {
    return (
      <DriverCard
        text={card.text}
        lang={p.driver_lang}
        uiLang={p.passenger_lang}
        subtitle={card.subtitle}
        onReplay={() => tts.speak(card.text, driverLocale)}
        onClose={() => {
          tts.cancel();
          if (card.rideId) navigate(`/ride/${card.rideId}`);
          else setCard(null);
        }}
        closeLabel={card.rideId ? ui("startConversation") : ui("close")}
      />
    );
  }

  return (
    <main className="page home">
      <TopBar
        right={
          <>
            <Link to="/history" className="icon-btn icon-btn-ghost" aria-label={ui("rideHistory")} title={ui("rideHistory")}>
              <Icon name="history" size={22} />
            </Link>
            <Link to="/settings" className="icon-btn icon-btn-ghost" aria-label={ui("settings")} title={ui("settings")}>
              <Icon name="settings" size={22} />
            </Link>
          </>
        }
      />
      <ActiveAlertBanner lang={p.passenger_lang} />

      {offline && <Notice tone="error">{ui("offlinePhrases")}</Notice>}

      <button
        type="button"
        className="pair"
        onClick={() => setPickDriverLang(true)}
        aria-label={`${ui("driverLanguage")}: ${nativeName(p.driver_lang)}. Tap to change.`}
      >
        <span lang={p.passenger_lang}>{nativeName(p.passenger_lang, p.passenger_lang_name)}</span>
        <span aria-hidden="true">⇄</span>
        <span lang={p.driver_lang} className="pair-driver">
          {nativeName(p.driver_lang, p.driver_lang_name)}
        </span>
        <span className="pair-edit">
          <Icon name="edit" size={16} />
        </span>
      </button>

      {offline && phrases.length > 0 && (
        <section className="offline-phrases" aria-label="Quick phrases">
          {phrases.map((ph) => (
            <button
              key={ph.key}
              type="button"
              className={`quick-btn ${ph.key === "stop_here" ? "quick-stop" : ""}`}
              onClick={() => showPhrase(ph)}
            >
              {ph.label}
            </button>
          ))}
        </section>
      )}

      <section className={`hero ${pending ? "hero-compact" : ""}`}>
        <MicButton
          active={listening}
          onClick={toggleMic}
          label={ui("tapToSpeak")}
          disabled={!micAvailable || translating}
        />
        <p className="hero-hint" lang={p.passenger_lang} aria-live="polite">
          {translating ? `${ui("translating")}…` : listening ? `${ui("listening")}…` : ui("tapToSpeak")}
        </p>
        {capturing && stt.interim && <p className="interim">{stt.interim}</p>}
        {!capturing && !pending && stt.listening && (
          <p className="muted small">
            🎤 {p.passenger_lang === "hi" && !p.english_screens ? "राइड शुरू करने के लिए “राइड शुरू” बोलिए" : "Say “start ride” to begin"}
          </p>
        )}
        {stt.error === "not-allowed" && <Notice tone="error">{ui("micBlocked")}</Notice>}
        {!micAvailable && <Notice tone="warn">{ui("noSpeechSupport")}</Notice>}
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
          placeholder={ui("typeHint")}
          maxLength={300}
          lang={p.passenger_lang}
          aria-label={ui("typeHint")}
        />
        <button
          type="submit"
          className="type-go"
          disabled={!typed.trim() || translating}
          aria-label={ui("translate")}
          title={ui("translate")}
        >
          <Icon name="arrowRight" size={22} />
        </button>
      </form>

      {pending && (
        <section className="confirm">
          <div className="confirm-line">
            <span className="label">{ui("youSaid")}</span>
            <span lang={p.passenger_lang}>{pending.said || "—"}</span>
          </div>
          {pending.result?.translation ? (
            <div className={`confirm-line big ${pending.result.low_confidence ? "amber" : ""}`}>
              <span className="label">{ui("driverHears")}</span>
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
              <Icon name="volume" size={18} /> {ui("speak")}
            </button>
            <button type="button" className="btn" onClick={() => { setPending(null); void toggleMic(); }}>
              <Icon name="mic" size={18} /> {ui("sayAgain")}
            </button>
          </div>
        </section>
      )}

      <section className="home-actions">
        <button type="button" className="btn btn-outline" onClick={startWithoutDestination}>
          <Icon name="message" size={18} /> {ui("startNoDest")}
        </button>
      </section>

      {pickDriverLang && (
        <Sheet title={ui("driverLanguage")} onClose={() => setPickDriverLang(false)}>
          <LanguageGrid value={p.driver_lang} onChange={(c) => void changeDriverLang(c)} exclude={p.passenger_lang} />
        </Sheet>
      )}
    </main>
  );
}
