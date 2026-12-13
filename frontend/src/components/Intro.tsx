import { useEffect, useRef } from "react";
import { prefetchVoice } from "../audio/guideVoice";
import { setMascotMuted, useMascotMuted, useMascotVoice } from "../audio/mascot";
import { useSpeechRecognition, type Utterance } from "../hooks/useSpeechRecognition";
import { commandIn, guideLine, interruptIn } from "../utils/guide";

const LINE =
  "Hi, I'm RideSaathi! I'll help you talk to your driver in their language, and keep you safe on every ride. Let's get started!";

/** The hello, recorded in a cute cartoon-style voice (frontend/public/intro-hi.mp3). */
const CLIP = "/intro-hi.mp3";

/**
 * First launch only: the mascot says hello before setup starts, in the same voice the setup
 * guide goes on in. Browsers may block speech until the first tap, so tapping the mascot (or
 * the bubble) says it again. By voice: "start" / "next" goes on, "stop" cuts the hello short,
 * "silence" mutes the mascot (on the next screens too).
 */
export function Intro({ onDone }: { onDone: () => void }) {
  const mascot = useMascotVoice();
  const muted = useMascotMuted();
  const talking = mascot.speaking;
  const greeted = useRef(false);

  const sayHi = () => {
    if (muted) setMascotMuted(false);
    mascot.say(LINE, "en", undefined, CLIP);
  };

  // Say hello as soon as the screen opens.
  useEffect(() => {
    if (greeted.current) return;
    greeted.current = true;
    // The setup guide's first question, ready by the time they tap "Let's get started".
    prefetchVoice([guideLine("askLang", "en")], "en");
    mascot.say(LINE, "en", undefined, CLIP);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onUtterance = (u: Utterance) => {
    const text = u.text.trim();
    if (!text) return;
    if (mascot.speaking) {
      const interrupt = interruptIn(text);
      if (interrupt === "quiet") setMascotMuted(true);
      else if (interrupt === "stop") mascot.skip();
      // Anything else may be the mascot's own "Let's get started!" coming back through the mic.
      return;
    }
    const command = commandIn(text);
    if (command === "quiet") setMascotMuted(true);
    else if (command === "unmute") sayHi();
    else if (command === "repeat") sayHi();
    else if (command === "next" || command === "startRide") onDone();
  };

  const stt = useSpeechRecognition({ locale: "en-IN", onUtterance });
  const { start, stop, interim } = stt;
  useEffect(() => {
    if (stt.supported) start();
    return stop;
  }, [start, stop, stt.supported]);

  // "Stop" / "silence" over the hello: act on it at once.
  useEffect(() => {
    if (!talking || !interim) return;
    const interrupt = interruptIn(interim);
    if (!interrupt) return;
    stop();
    start();
    if (interrupt === "quiet") setMascotMuted(true);
    else mascot.skip();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interim, talking]);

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

  const hint = talking
    ? "🔊 Speaking… say “stop” or “silence”"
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
        aria-label="Hear RideSaathi say hello"
      >
        <span className="intro-face" aria-hidden="true">🛺</span>
        <span className="intro-wave" aria-hidden="true">👋</span>
      </button>
      <button type="button" className="intro-bubble" onClick={sayHi}>
        <strong>Hi, I'm RideSaathi!</strong>
        <span>I'll help you talk to your driver in their language, and keep you safe on every ride.</span>
        <span className="muted small">{hint}</span>
      </button>
      <button type="button" className="btn btn-primary intro-go" onClick={onDone}>
        Let's get started
      </button>
    </section>
  );
}
