import { useEffect, useRef } from "react";
import { prefetchVoice } from "../audio/guideVoice";
import { setAnaHeld, setMascotMuted, useAnaHeld, useMascotMuted, useMascotVoice } from "../audio/mascot";
import { AnaFace } from "./AnaFace";
import { useSpeechRecognition, type Utterance } from "../hooks/useSpeechRecognition";
import { anaCommandIn, commandIn, guideLine } from "../utils/guide";

const LINE =
  "Hi, I'm Ana, your RideSaathi! I'll help you talk to your driver in their language, and keep you safe on every ride. Let's get started!";

/** The hello, recorded in Ana's voice (frontend/public/intro-hi.mp3: edge-tts en-US-AnaNeural, +8% rate). */
const CLIP = "/intro-hi.mp3";

/**
 * First launch only: Ana says hello before setup starts, in the same voice she goes on in.
 * Browsers may block speech until the first tap, so tapping her (or the bubble) says it again.
 * By voice: "start" / "next" goes on, "Ana hold" puts her on hold (on the next screens too),
 * "Ana start" wakes her.
 */
export function Intro({ onDone }: { onDone: () => void }) {
  const mascot = useMascotVoice();
  const muted = useMascotMuted();
  const held = useAnaHeld();
  const talking = mascot.speaking;

  const sayHi = () => {
    if (muted) setMascotMuted(false);
    setAnaHeld(false);
    mascot.say(LINE, "en", undefined, CLIP);
  };

  // Say hello as soon as the screen opens. Stopped when it closes: in development React opens
  // it twice, and the second time must say it (a "said it already" flag would leave it silent).
  useEffect(() => {
    // The setup guide's first question, ready by the time they tap "Let's get started".
    prefetchVoice([guideLine("askLang", "en")], "en");
    mascot.say(LINE, "en", undefined, CLIP);
    return mascot.hush;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** "Ana hold" / "Ana start": true when the words were one of these. */
  const anaCommand = (text: string): boolean => {
    const ana = anaCommandIn(text);
    if (ana === "hold") setAnaHeld(true);
    // Awake already, "Ana start" means "let's start".
    else if (ana === "start") (held ? sayHi : onDone)();
    return ana !== null;
  };

  const onUtterance = (u: Utterance) => {
    const text = u.text.trim();
    if (!text || anaCommand(text)) return;
    // On hold, only "Ana start" counts. While she talks, anything else may be her own
    // "Let's get started!" coming back through the mic.
    if (held || mascot.speaking) return;
    const command = commandIn(text);
    if (command === "repeat") sayHi();
    else if (command === "next" || command === "startRide") onDone();
  };

  const stt = useSpeechRecognition({ locale: "en-IN", onUtterance });
  const { start, stop, interim } = stt;
  useEffect(() => {
    if (stt.supported) start();
    return stop;
  }, [start, stop, stt.supported]);

  // "Ana hold" / "Ana start": act on it at once, not after the pause that ends the sentence.
  useEffect(() => {
    if (!interim) return;
    const ana = anaCommandIn(interim);
    if (!ana || (ana === "hold") === held) return;
    stop(); // forget the half-heard sentence, so it isn't taken again
    start();
    anaCommand(interim);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interim]);

  // The hello is over: forget what the microphone heard of it.
  const wasTalking = useRef(talking);
  useEffect(() => {
    if (wasTalking.current && !talking && stt.supported) {
      stop();
      start();
    }
    wasTalking.current = talking;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [talking]);

  const hint = held
    ? "😴 On hold: say “Ana start”, or tap me"
    : talking
      ? "🔊 Speaking… say “Ana hold” to pause me"
      : muted
        ? "🔇 Muted: tap to hear me"
        : stt.listening
          ? "🎤 Say “let's start”, or tap to hear me again"
          : "🔈 Tap to hear me";

  return (
    <section className="intro">
      <button
        type="button"
        className={`intro-mascot${talking ? " talking" : ""}`}
        onClick={sayHi}
        aria-label="Hear Ana say hello"
      >
        <AnaFace
          className="intro-face"
          mood={held ? "held" : talking ? "talking" : stt.listening ? (interim ? "hearing" : "listening") : "idle"}
        />
        <span className="intro-wave" aria-hidden="true">👋</span>
      </button>
      <button type="button" className="intro-bubble" onClick={sayHi}>
        <strong>Hi, I'm Ana, your RideSaathi!</strong>
        <span>I'll help you talk to your driver in their language, and keep you safe on every ride.</span>
        <span className="muted small">{hint}</span>
      </button>
      <button type="button" className="btn btn-primary intro-go" onClick={onDone}>
        Let's get started
      </button>
    </section>
  );
}
