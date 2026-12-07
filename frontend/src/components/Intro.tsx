import { useEffect, useRef, useState } from "react";
import { prefetchVoice } from "../audio/guideVoice";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import { guideLine } from "../utils/guide";

const LINE =
  "Hi, I'm RideSaathi! I'll help you talk to your driver in their language, and keep you safe on every ride. Let's get started!";

// A bright, high voice: a female one if the phone has it, with the pitch raised to sound young.
const KID_VOICE = { style: "female" as const, chosen: {} };

/** A recorded clip in a cartoon-style neural voice (frontend/public/intro-hi.mp3). */
const CLIP = "/intro-hi.mp3";

/**
 * First launch only: the mascot says hello before setup starts. Browsers may block speech until the
 * first tap, so tapping the mascot (or the bubble) says it again.
 */
export function Intro({ onDone }: { onDone: () => void }) {
  const tts = useSpeechSynthesis();
  const [talking, setTalking] = useState(false);
  const greeted = useRef(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const clipMissing = useRef(false);

  /** The phone's own voice: only if the recorded clip isn't there. */
  const speakFallback = () => {
    setTalking(true);
    tts.speak(LINE, "en-IN", { pitch: 1.6, rate: 1.05, pref: KID_VOICE, onEnd: () => setTalking(false) });
  };

  const sayHi = () => {
    if (clipMissing.current) return speakFallback();
    if (!audio.current) {
      const a = new Audio(CLIP);
      a.onplaying = () => setTalking(true);
      a.onended = () => setTalking(false);
      a.onpause = () => setTalking(false);
      a.onerror = () => {
        clipMissing.current = true;
        speakFallback();
      };
      audio.current = a;
    }
    const a = audio.current;
    a.currentTime = 0;
    // Blocked until the first tap on some browsers: tapping the mascot plays it then.
    a.play().catch(() => setTalking(false));
  };

  // Say hello as soon as the screen opens.
  useEffect(() => {
    if (greeted.current) return;
    greeted.current = true;
    sayHi();
    // The setup guide's first question, ready in the same cute voice by the time they tap "Let's get started".
    prefetchVoice([guideLine("askLang", "en")], "en");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Don't keep talking over the next screen.
  const { cancel } = tts;
  useEffect(
    () => () => {
      cancel();
      audio.current?.pause();
    },
    [cancel],
  );

  return (
    <section className="intro">
      <button
        type="button"
        className={`intro-mascot${talking ? " talking" : ""}`}
        onClick={sayHi}
        aria-label="Hear RideSaathi say hello"
      >
        <span className="intro-face" aria-hidden="true">🛺</span>
        <span className="intro-wave" aria-hidden="true">👋</span>
      </button>
      <button type="button" className="intro-bubble" onClick={sayHi}>
        <strong>Hi, I'm RideSaathi!</strong>
        <span>I'll help you talk to your driver in their language, and keep you safe on every ride.</span>
        <span className="muted small">{talking ? "🔊 Speaking…" : "🔈 Tap to hear me"}</span>
      </button>
      <button type="button" className="btn btn-primary intro-go" onClick={onDone}>
        Let's get started
      </button>
    </section>
  );
}
