import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ApiError, api } from "../api/client";
import type { LangCode, Message, OutputMode, QuickPhrase, RouteStep, Speaker } from "../api/types";
import { ChatBubble } from "../components/ChatBubble";
import { DriverCard } from "../components/DriverCard";
import { Icon } from "../components/Icon";
import { MicButton } from "../components/MicButton";
import { NavPanel } from "../components/NavPanel";
import { Notice } from "../components/Notice";
import { OutputToggle } from "../components/OutputToggle";
import { QuickPhrases } from "../components/QuickPhrases";
import { SafetyShield, type SosState } from "../components/SafetyShield";
import { Sheet } from "../components/Sheet";
import { useAudioRecorder } from "../hooks/useAudioRecorder";
import { useDemoPlayer } from "../hooks/useDemoPlayer";
import { useWatchPosition } from "../hooks/useGeolocation";
import { useRideConversation } from "../hooks/useRideConversation";
import { useSpeechRecognition, type Utterance } from "../hooks/useSpeechRecognition";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import { useWakeLock } from "../hooks/useWakeLock";
import { useApp } from "../state/AppContext";
import { containsAnySafeWord, localeOf, nativeName, t } from "../utils/languages";

type SosTriggerKind = "safe_word" | "long_press";
const other = (s: Speaker): Speaker => (s === "passenger" ? "driver" : "passenger");
/** Vibration the passenger can feel but the driver won't notice. */
const buzz = (pattern: number | number[]) => navigator.vibrate?.(pattern);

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
  useWakeLock(!conv.ended);

  const [mode, setMode] = useState<OutputMode>(profile?.output_mode ?? "text");
  const [turn, setTurn] = useState<Speaker>("passenger");
  // Hands-free by default: the mic is on as soon as the ride opens and stays on.
  // It pauses itself while the app speaks; the mic button pauses/resumes it.
  const [micOn, setMicOn] = useState(!demo);
  const [sos, setSos] = useState<SosState>("none");
  const [endSheet, setEndSheet] = useState(false);
  const [driverCard, setDriverCard] = useState<{ text: string; subtitle: string } | null>(null);
  const lastSosTrigger = useRef<SosTriggerKind>("long_press");
  const warnedVoice = useRef<Set<string>>(new Set());
  const listRef = useRef<HTMLDivElement>(null);

  const ride = conv.ride;
  const passengerLang: LangCode = ride?.passenger_lang ?? profile?.passenger_lang ?? "en";
  const driverLang: LangCode = ride?.driver_lang ?? profile?.driver_lang ?? "en";
  const turnLang = turn === "passenger" ? passengerLang : driverLang;
  const safeWord = profile?.safe_word ?? "";
  const safeVariants = profile?.safe_word_variants ?? [];
  const speakToDriver = profile?.speak_to_driver ?? true;
  const ui = (key: Parameters<typeof t>[0], vars?: Record<string, string>) => t(key, passengerLang, vars);

  // --- Output ------------------------------------------------------------------

  /**
   * Voice mode speaks everything. Text mode keeps the driver's words on screen only,
   * but still speaks the passenger's words to the driver unless they turned that off.
   * `force` is for quick phrases, turn-by-turn and the ▶ button.
   */
  const speakOut = useCallback(
    (text: string, lang: LangCode, force = false) =>
      new Promise<void>((resolve) => {
        const toDriver = lang === driverLang && lang !== passengerLang;
        if (!force && mode !== "voice" && !(toDriver && speakToDriver)) return resolve();
        const { hasVoice } = tts.speak(text, localeOf(lang), { onEnd: resolve });
        if (!hasVoice && !warnedVoice.current.has(lang)) {
          warnedVoice.current.add(lang);
          notify(`No ${nativeName(lang)} voice on this device. Show the screen instead.`, "warn");
        }
      }),
    [driverLang, mode, notify, passengerLang, speakToDriver, tts],
  );

  // --- Safety ------------------------------------------------------------------

  const triggerSos = useCallback(
    async (trigger: SosTriggerKind) => {
      lastSosTrigger.current = trigger;
      setSos("sending");
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const pos = positionRef.current;
        try {
          await api.raiseSos({ trigger, ride_id: id, lat: pos?.lat, lng: pos?.lng });
          setSos("sent"); // Only a small green dot. Nothing the driver would notice.
          buzz([30, 80, 30]);
          return;
        } catch {
          await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
        }
      }
      setSos("failed");
      buzz([400, 150, 400]);
    },
    [id, positionRef],
  );

  // --- Input -------------------------------------------------------------------

  const handleText = useCallback(
    async (text: string, opts: { lang?: LangCode; confidence?: number; speaker?: Speaker }) => {
      const speaker = opts.speaker ?? turn;
      // Checked whoever's turn it is: in an emergency the passenger may speak while
      // the app is listening for the driver.
      if (containsAnySafeWord(text, safeWord, safeVariants)) {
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
          buzz([30, 80, 30]);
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
    [conv, notify, positionRef, safeVariants, safeWord, speakOut, triggerSos, turn],
  );

  const onUtterance = useCallback(
    (u: Utterance) => void handleText(u.text, { lang: turnLang, confidence: u.confidence }),
    [handleText, turnLang],
  );

  const stt = useSpeechRecognition({
    locale: localeOf(turnLang),
    onUtterance,
    hideInterim: (text) => containsAnySafeWord(text, safeWord, safeVariants),
  });

  // The mic pauses while the app is speaking so it doesn't hear itself.
  const shouldListen = micOn && !tts.speaking && !conv.ended && !demo && stt.supported && !endSheet;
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
      notify(ui("sayAgain"));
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

  const endRide = async () => {
    setEndSheet(false);
    tts.cancel();
    await conv.end();
    navigate(`/summary/${id}`);
  };

  const undoEnd = async () => {
    try {
      await conv.resume();
    } catch {
      notify("Couldn't reopen the ride.", "error");
    }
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

  const canUseRecorder = !stt.supported && recorder.supported && status?.stt_enabled;
  const statusText = !micOn
    ? ui("paused")
    : tts.speaking
      ? `${ui("speaking")}…`
      : conv.sending
        ? `${ui("translating")}…`
        : `${ui("listening")}…`;

  return (
    <main className="page ride">
      <header className="ride-top">
        <button
          type="button"
          className="icon-btn icon-btn-ghost"
          onClick={() => (conv.ended ? navigate("/") : setEndSheet(true))}
          aria-label="Back"
        >
          <Icon name="back" size={22} />
        </button>
        <div className="ride-title">
          {ride.destination_text ? (
            <>
              <Icon name="pin" size={18} className="ride-title-icon" />
              <span lang={passengerLang}>{ride.destination_text}</span>
            </>
          ) : (
            <span>{ui("conversation")}</span>
          )}
        </div>
        <SafetyShield
          onTrigger={() => void triggerSos("long_press")}
          onRetry={() => void triggerSos(lastSosTrigger.current)}
          state={sos}
        />
      </header>

      <div className="ride-controls">
        <OutputToggle value={mode} onChange={setMode} lang={passengerLang} />
        {!conv.ended && (
          <button type="button" className="btn btn-small btn-end" onClick={() => setEndSheet(true)}>
            <Icon name="close" size={16} /> {ui("endRide")}
          </button>
        )}
      </div>

      {demo && (
        <div className="demo-bar">
          <span>
            Demo ride {Math.min(demoPlayer.index + 1, demoPlayer.total)}/{demoPlayer.total}
            {mode === "text" && " · switch to 🎧 Voice to hear both sides"}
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
          <div className="chat-empty">
            <span className="chat-empty-icon">
              <Icon name="mic" size={30} />
            </span>
            <p>{micOn ? ui("emptyChat") : ui("tapMicToStart")}</p>
            <p className="muted small">{ui("tapBubbleHint")}</p>
          </div>
        )}
        {conv.messages.map((m) => (
          <ChatBubble
            key={m.id}
            message={m}
            passengerLang={passengerLang}
            onPlay={(msg) => msg.translation && void speakOut(msg.translation, msg.target_lang, true)}
            onShowDriver={(msg) => {
              if (!msg.translation) return;
              setDriverCard({ text: msg.translation, subtitle: msg.original_text });
              void speakOut(msg.translation, driverLang, true);
            }}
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
          <strong>{ui("rideEnded")}</strong>
          <div className="row">
            {conv.endedNow && !demo && (
              <button type="button" className="btn" onClick={() => void undoEnd()}>
                <Icon name="repeat" size={16} /> {ui("undo")}
              </button>
            )}
            <Link to={`/summary/${ride.id}`} className="btn btn-primary">
              {ui("seePhrases")}
            </Link>
          </div>
        </section>
      ) : (
        <footer className="ride-bottom">
          <QuickPhrases phrases={conv.phrases} onPick={onPhrase} disabled={demoPlayer.playing} />

          {!demo && (
            <div className="talk">
              <div className="turn-box">
                <div className={`turn-status small ${micOn ? "live" : ""}`} aria-live="polite">
                  <span className="live-dot" aria-hidden="true" />
                  {statusText}
                </div>
                <div className="turn-seg" role="radiogroup" aria-label={ui("whoSpeaks")}>
                  {(["passenger", "driver"] as const).map((s) => {
                    const lang = s === "passenger" ? passengerLang : driverLang;
                    return (
                      <button
                        key={s}
                        type="button"
                        role="radio"
                        aria-checked={turn === s}
                        className={`turn-opt turn-${s} ${turn === s ? "on" : ""}`}
                        onClick={() => setTurn(s)}
                      >
                        <strong>{ui(s === "passenger" ? "you" : "driver")}</strong>
                        <span lang={lang}>{nativeName(lang)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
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

      {endSheet && (
        <Sheet title={ui("endRideQ")} onClose={() => setEndSheet(false)}>
          <button type="button" className="btn btn-primary" onClick={() => void endRide()}>
            {ui("endRide")}
          </button>
          <button type="button" className="btn" onClick={() => navigate("/")}>
            {ui("leaveOpen")}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setEndSheet(false)}>
            {ui("keepRiding")}
          </button>
        </Sheet>
      )}

      {/* Overlay, so the conversation and route keep their state underneath. */}
      {driverCard && (
        <DriverCard
          text={driverCard.text}
          lang={driverLang}
          uiLang={passengerLang}
          subtitle={driverCard.subtitle}
          onReplay={() => void speakOut(driverCard.text, driverLang, true)}
          onClose={() => {
            tts.cancel();
            setDriverCard(null);
          }}
        />
      )}
    </main>
  );
}
