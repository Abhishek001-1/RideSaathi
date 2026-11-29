import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ApiError, api } from "../api/client";
import type { LangCode, Message, OutputMode, QuickPhrase, RouteStep, Speaker } from "../api/types";
import { ChatBubble } from "../components/ChatBubble";
import { MicButton } from "../components/MicButton";
import { NavPanel } from "../components/NavPanel";
import { Notice } from "../components/Notice";
import { OutputToggle } from "../components/OutputToggle";
import { QuickPhrases } from "../components/QuickPhrases";
import { SafetyShield } from "../components/SafetyShield";
import { useAudioRecorder } from "../hooks/useAudioRecorder";
import { useDemoPlayer } from "../hooks/useDemoPlayer";
import { useWatchPosition } from "../hooks/useGeolocation";
import { useRideConversation } from "../hooks/useRideConversation";
import { useSpeechRecognition, type Utterance } from "../hooks/useSpeechRecognition";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import { useApp } from "../state/AppContext";
import { containsSafeWord, localeOf, nativeName, t } from "../utils/languages";

type SosState = "none" | "sent" | "failed";
const other = (s: Speaker): Speaker => (s === "passenger" ? "driver" : "passenger");

export function Ride() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const demo = params.get("demo") === "1";
  const navigate = useNavigate();
  const { profile, status, notify } = useApp();
  const conv = useRideConversation(id);
  const tts = useSpeechSynthesis();
  const recorder = useAudioRecorder();
  const { positionRef } = useWatchPosition(!conv.ended);

  const [mode, setMode] = useState<OutputMode>(profile?.output_mode ?? "text");
  const [turn, setTurn] = useState<Speaker>("passenger");
  // Hands-free by default: the mic is on as soon as the ride opens and stays on.
  // It pauses itself while the app speaks; the mic button pauses/resumes it.
  const [micOn, setMicOn] = useState(!demo);
  const [sos, setSos] = useState<SosState>("none");
  const warnedVoice = useRef<Set<string>>(new Set());
  const listRef = useRef<HTMLDivElement>(null);

  const ride = conv.ride;
  const passengerLang: LangCode = ride?.passenger_lang ?? profile?.passenger_lang ?? "en";
  const driverLang: LangCode = ride?.driver_lang ?? profile?.driver_lang ?? "en";
  const turnLang = turn === "passenger" ? passengerLang : driverLang;
  const safeWord = profile?.safe_word ?? "";

  // --- Output ------------------------------------------------------------------

  /** Speak if Voice mode is on, or when forced (quick phrases, turn-by-turn, play button). */
  const speakOut = useCallback(
    (text: string, lang: LangCode, force = false) =>
      new Promise<void>((resolve) => {
        if (!force && mode !== "voice") return resolve();
        const { hasVoice } = tts.speak(text, localeOf(lang), { onEnd: resolve });
        if (!hasVoice && !warnedVoice.current.has(lang)) {
          warnedVoice.current.add(lang);
          notify(`No ${nativeName(lang)} voice on this device. Show the screen instead.`, "warn");
        }
      }),
    [mode, notify, tts],
  );

  // --- Safety ------------------------------------------------------------------

  const triggerSos = useCallback(
    async (trigger: "safe_word" | "long_press") => {
      const pos = positionRef.current;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          await api.raiseSos({ trigger, ride_id: id, lat: pos?.lat, lng: pos?.lng });
          setSos("sent"); // Only a small green dot. Nothing the driver would notice.
          return;
        } catch {
          await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
        }
      }
      setSos("failed");
    },
    [id, positionRef],
  );

  // --- Input -------------------------------------------------------------------

  const handleText = useCallback(
    async (text: string, opts: { lang?: LangCode; confidence?: number; speaker?: Speaker }) => {
      const speaker = opts.speaker ?? turn;
      if (speaker === "passenger" && containsSafeWord(text, safeWord)) {
        void triggerSos("safe_word");
        return;
      }
      const pos = positionRef.current;
      try {
        const result = await conv.send({
          speaker,
          text,
          lang: opts.lang,
          stt_confidence: opts.confidence || undefined,
          lat: pos?.lat,
          lng: pos?.lng,
        });
        if (!result) return;
        if (result.sos_triggered) {
          setSos("sent");
          return;
        }
        const m = result.message;
        if (m && !m.unclear) setTurn(other(m.speaker));
        if (result.speak_text && result.speak_lang && m) {
          await speakOut(result.speak_text, result.speak_lang);
        }
      } catch (e) {
        notify(e instanceof ApiError ? e.message : "No connection. Use quick phrases.", "error");
      }
    },
    [conv, notify, positionRef, safeWord, speakOut, triggerSos, turn],
  );

  const onUtterance = useCallback(
    (u: Utterance) => void handleText(u.text, { lang: turnLang, confidence: u.confidence }),
    [handleText, turnLang],
  );

  const stt = useSpeechRecognition({
    locale: localeOf(turnLang),
    onUtterance,
    hideInterim: (text) => containsSafeWord(text, safeWord),
  });

  // The mic pauses while the app is speaking so it doesn't hear itself.
  const shouldListen = micOn && !tts.speaking && !conv.ended && !demo && stt.supported;
  useEffect(() => {
    if (shouldListen) stt.start();
    else stt.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldListen]);

  /** Fallback for browsers without speech recognition: record, then server STT auto-detects the language. */
  const toggleRecorder = async () => {
    if (!recorder.recording) return recorder.start();
    const blob = await recorder.stop();
    if (!blob) return;
    try {
      const r = await api.stt(blob);
      if (!r.text) {
        await handleText("", { lang: turnLang });
        return;
      }
      const lang = r.lang === passengerLang || r.lang === driverLang ? r.lang : turnLang;
      await handleText(r.text, { lang, speaker: lang === driverLang ? "driver" : "passenger" });
    } catch (e) {
      notify(e instanceof ApiError ? e.message : "Speech service unreachable.", "error");
    }
  };

  // --- Actions -----------------------------------------------------------------

  const onPhrase = async (p: QuickPhrase) => {
    try {
      const out = await conv.sendPhrase(p);
      if (out) await speakOut(out.text, out.lang, true);
      setTurn("driver");
    } catch (e) {
      notify(e instanceof ApiError ? e.message : "Couldn't send.", "error");
    }
  };

  const askRepeat = async (m: Message) => {
    if (m.speaker === "passenger") {
      setTurn("passenger");
      notify(t("sayAgain", passengerLang));
      return;
    }
    try {
      const r = await conv.send({ speaker: "passenger", kind: "quick_phrase", phrase_key: "repeat" });
      if (r?.speak_text) await speakOut(r.speak_text, driverLang, true);
      setTurn("driver");
    } catch {
      notify("Couldn't send.", "error");
    }
  };

  const confirmAmount = async (m: Message, ok: boolean) => {
    try {
      await conv.confirmAmount(m, ok);
      if (!ok) {
        const r = await conv.send({ speaker: "passenger", kind: "quick_phrase", phrase_key: "how_much" });
        if (r?.speak_text) await speakOut(r.speak_text, driverLang, true);
        setTurn("driver");
      }
    } catch {
      notify("Couldn't save.", "error");
    }
  };

  const onAnnounce = (step: RouteStep) => {
    notify(`→ ${step.passenger_text}`);
    void speakOut(step.driver_text, driverLang, true);
  };

  const demoPlayer = useDemoPlayer({
    enabled: demo && !!ride && !conv.ended,
    send: conv.send,
    speak: (text, lang) => speakOut(text, lang),
  });

  // Keep the newest message in view.
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [conv.messages.length, stt.interim]);

  if (conv.loadError) {
    return (
      <main className="page">
        <Notice tone="error">{conv.loadError}</Notice>
        <Link to="/" className="btn">Home</Link>
      </main>
    );
  }
  if (!ride) return <main className="page center muted">Loading ride…</main>;

  const listeningFor = turn === "passenger" ? t("you", passengerLang) : t("driver", passengerLang);
  const canUseRecorder = !stt.supported && recorder.supported && status?.stt_enabled;

  return (
    <main className="page ride">
      <header className="ride-top">
        <button type="button" className="link" onClick={() => navigate("/")} aria-label="Home">
          ←
        </button>
        <OutputToggle value={mode} onChange={setMode} />
        <SafetyShield onTrigger={() => void triggerSos("long_press")} active={sos === "sent"} />
        {sos === "failed" && <span className="sos-dot sos-dot-failed" title="Alert not sent. Check connection." />}
      </header>

      {ride.destination_text && (
        <div className="dest">
          📍 <span lang={passengerLang}>{ride.destination_text}</span>
        </div>
      )}

      {demo && (
        <div className="demo-bar">
          <span>
            Demo ride {Math.min(demoPlayer.index + 1, demoPlayer.total)}/{demoPlayer.total}
            {mode === "text" && " · switch to 🎧 Voice to hear it"}
          </span>
          {demoPlayer.playing && (
            <button type="button" className="link" onClick={() => demoPlayer.setPaused(!demoPlayer.paused)}>
              {demoPlayer.paused ? "Resume" : "Pause"}
            </button>
          )}
        </div>
      )}

      {!demo && !conv.ended && (
        <NavPanel driverLang={driverLang} passengerLang={passengerLang} onAnnounce={onAnnounce} />
      )}

      <div className="chat" ref={listRef} aria-live="polite">
        {conv.messages.length === 0 && (
          <p className="muted center">
            {micOn
              ? "Just talk. Each pause of about a second sends the sentence. The speaker switches automatically after each one."
              : "Tap the mic to start listening."}
          </p>
        )}
        {conv.messages.map((m) => (
          <ChatBubble
            key={m.id}
            message={m}
            passengerLang={passengerLang}
            onPlay={(msg) => msg.translation && void speakOut(msg.translation, msg.target_lang, true)}
            onAskRepeat={askRepeat}
            onRetranslate={(msg, lang) => void conv.retranslate(msg, lang).catch(() => notify("Couldn't re-translate.", "error"))}
            onConfirmAmount={confirmAmount}
          />
        ))}
        {stt.interim && (
          <div className={`bubble-row ${turn === "passenger" ? "mine" : "theirs"}`}>
            <div className="bubble bubble-interim">{stt.interim}</div>
          </div>
        )}
        {conv.sending && <div className="typing" aria-label="Translating">•••</div>}
      </div>

      {conv.ended ? (
        <section className="ended">
          <strong>Ride ended</strong>
          <Link to={`/summary/${ride.id}`} className="btn btn-primary">
            See phrases you used
          </Link>
        </section>
      ) : (
        <footer className="ride-bottom">
          <QuickPhrases phrases={conv.phrases} onPick={onPhrase} disabled={demoPlayer.playing} />

          {!demo && (
            <div className="talk">
              <button
                type="button"
                className={`turn turn-${turn}`}
                onClick={() => setTurn(other(turn))}
                aria-label="Switch who is speaking"
              >
                <span className="small muted">
                  {!micOn ? "Paused · tap mic" : tts.speaking ? "Speaking…" : conv.sending ? "Translating…" : `${t("listening", passengerLang)}…`}
                </span>
                <strong>
                  {listeningFor} · <span lang={turnLang}>{nativeName(turnLang)}</span>
                </strong>
                <span className="small muted">tap to switch ⇄</span>
              </button>
              {stt.supported ? (
                <MicButton
                  active={micOn}
                  onClick={() => setMicOn((v) => !v)}
                  label={micOn ? "Pause listening" : "Resume listening"}
                  size="md"
                />
              ) : canUseRecorder ? (
                <MicButton active={recorder.recording} onClick={() => void toggleRecorder()} label="Record" size="md" />
              ) : (
                <MicButton active={false} onClick={() => undefined} label="Voice unavailable" size="md" disabled />
              )}
            </div>
          )}
          {stt.error === "not-allowed" && <Notice tone="error">Microphone blocked. Allow it in your browser settings.</Notice>}
          {stt.error === "network" && <Notice tone="warn">Speech recognition needs internet. Quick phrases still work.</Notice>}
          {!stt.supported && !canUseRecorder && !demo && (
            <Notice tone="warn">This browser has no speech recognition. Use Chrome or Edge, or the quick phrases.</Notice>
          )}
        </footer>
      )}
    </main>
  );
}
