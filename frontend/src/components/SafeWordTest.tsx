import { useCallback, useEffect, useState } from "react";
import type { LangCode } from "../api/types";
import { useSpeechRecognition, type Utterance } from "../hooks/useSpeechRecognition";
import { containsAnySafeWord, localeOf, nativeName, t, usableVariant } from "../utils/languages";
import { Icon } from "./Icon";
import { MicButton } from "./MicButton";

type Stage = "idle" | "listen-p" | "confirm-p" | "listen-d" | "confirm-d" | "done";

interface Props {
  safeWord: string;
  passengerLang: LangCode;
  driverLang: LangCode;
  variants: string[];
  onChange: (variants: string[]) => void;
  /** True while the test has the microphone (so the setup guide doesn't listen or talk over it). */
  onBusy?: (busy: boolean) => void;
}

/**
 * The passenger says the safe word aloud, once as recognised in their language and once
 * in the driver's (the mic alternates between the two during a ride). Each transcript the
 * typed safe word wouldn't already match is stored, after the passenger confirms it.
 */
export function SafeWordTest({ safeWord, passengerLang, driverLang, variants, onChange, onBusy }: Props) {
  const [stage, setStage] = useState<Stage>(variants.length ? "done" : "idle");
  const [heard, setHeard] = useState("");
  const listeningDriver = stage === "listen-d" || stage === "confirm-d";
  const locale = localeOf(listeningDriver ? driverLang : passengerLang);

  const onUtterance = useCallback(
    (u: Utterance) => {
      setHeard(u.text);
      setStage((s) => (s === "listen-p" ? "confirm-p" : s === "listen-d" ? "confirm-d" : s));
    },
    [],
  );
  const stt = useSpeechRecognition({ locale, onUtterance });

  const listening = stage === "listen-p" || stage === "listen-d";
  const busy = stage !== "idle" && stage !== "done";
  useEffect(() => {
    onBusy?.(busy);
  }, [busy, onBusy]);
  useEffect(() => () => onBusy?.(false), [onBusy]);
  useEffect(() => {
    if (listening) stt.start();
    else stt.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listening, locale]);

  if (!stt.supported || safeWord.trim().length < 2) return null;

  const accept = () => {
    const clean = heard.trim();
    // A partial transcript ("umbrella" for "blue umbrella") would fire on ordinary speech: not stored.
    const useful = usableVariant(clean, safeWord) && !containsAnySafeWord(clean, safeWord, variants);
    if (useful) onChange([...variants, clean].slice(-6));
    setHeard("");
    setStage(stage === "confirm-p" ? "listen-d" : "done");
  };

  const ui = (key: Parameters<typeof t>[0], vars?: Record<string, string>) => t(key, passengerLang, vars);

  return (
    <div className="safeword-test">
      {stage === "idle" && (
        <button type="button" className="btn btn-outline" onClick={() => setStage("listen-p")}>
          <Icon name="mic" size={18} /> {ui("testSafeWord")}
        </button>
      )}

      {listening && (
        <div className="safeword-listen">
          <MicButton active onClick={() => setStage(variants.length ? "done" : "idle")} label="Stop" size="md" />
          <div>
            <strong>
              {stage === "listen-p" ? ui("testSafeWord") : ui("testSafeWordAgain", { lang: nativeName(driverLang) })}
            </strong>
            <div className="muted small">{stt.interim || `${ui("listening")}…`}</div>
          </div>
        </div>
      )}

      {(stage === "confirm-p" || stage === "confirm-d") && (
        <div className="safeword-confirm">
          <div className="muted small">{ui("weHeard")}</div>
          <div className="safeword-heard">{heard}</div>
          <div className="row">
            <button type="button" className="btn btn-small btn-primary" onClick={accept}>
              ✓ {ui("yes")}
            </button>
            <button
              type="button"
              className="btn btn-small"
              onClick={() => setStage(stage === "confirm-p" ? "listen-p" : "listen-d")}
            >
              <Icon name="repeat" size={16} /> {ui("tryAgain")}
            </button>
          </div>
        </div>
      )}

      {stage === "done" && (
        <div className="row-between">
          <span className="ok-text">✓ {ui("safeWordLearned")}</span>
          <button
            type="button"
            className="icon-btn icon-btn-ghost"
            aria-label={ui("tryAgain")}
            onClick={() => {
              onChange([]);
              setStage("listen-p");
            }}
          >
            <Icon name="repeat" size={18} />
          </button>
        </div>
      )}
    </div>
  );
}
