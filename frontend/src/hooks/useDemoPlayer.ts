import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import type { DemoLine, MessageResult } from "../api/types";

interface Deps {
  enabled: boolean;
  send: (input: Parameters<typeof api.postMessage>[1]) => Promise<MessageResult | null>;
  /** Speak and resolve when done (resolves at once when nothing is spoken). */
  speak: (text: string, lang: DemoLine["lang"], toDriver: boolean) => Promise<void>;
  onLine?: (line: DemoLine, result: MessageResult | null) => void;
}

const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

/**
 * Plays the scripted Hindi passenger ⇄ Kannada driver conversation through the
 * real ride API, so every edge case (unclear audio, fare check, stop) is shown.
 */
export function useDemoPlayer({ enabled, send, speak, onLine }: Deps) {
  const [lines, setLines] = useState<DemoLine[]>([]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const stopRef = useRef(false);
  const startedRef = useRef(false);
  // Latest callbacks, so toggling Voice/Text mid-demo takes effect immediately.
  const sendRef = useRef(send);
  const speakRef = useRef(speak);
  const onLineRef = useRef(onLine);
  pausedRef.current = paused;
  sendRef.current = send;
  speakRef.current = speak;
  onLineRef.current = onLine;

  useEffect(() => {
    if (!enabled) return;
    stopRef.current = false;
    api.demoScript().then((s) => setLines(s.lines)).catch(() => undefined);
    return () => {
      stopRef.current = true;
    };
  }, [enabled]);

  const run = useCallback(async () => {
    setPlaying(true);
    for (let i = 0; i < lines.length; i += 1) {
      while (pausedRef.current && !stopRef.current) await wait(200);
      if (stopRef.current) break;
      const line = lines[i];
      setIndex(i);
      await wait(line.pause_ms ?? 1200);
      let result: MessageResult | null = null;
      try {
        if (line.kind === "quick_phrase") {
          result = await sendRef.current({ speaker: line.speaker, kind: "quick_phrase", phrase_key: line.phrase_key });
        } else if (line.kind === "unclear") {
          result = await sendRef.current({ speaker: line.speaker, lang: line.lang, text: "", stt_confidence: 0.2 });
        } else {
          result = await sendRef.current({
            speaker: line.speaker,
            lang: line.lang,
            kind: line.kind === "destination" ? "destination" : "speech",
            text: line.text,
            translation: line.translation,
            overlapping: line.overlapping,
          });
        }
      } catch {
        break;
      }
      onLineRef.current?.(line, result);
      if (result?.speak_text && result.speak_lang) {
        await speakRef.current(result.speak_text, result.speak_lang, line.speaker === "passenger");
      }
      if (result?.ride_ended) break;
    }
    setIndex(lines.length);
    setPlaying(false);
  }, [lines]);

  useEffect(() => {
    if (enabled && lines.length && !startedRef.current) {
      startedRef.current = true;
      void run();
    }
  }, [enabled, lines, run]);

  return { playing, paused, setPaused, index, total: lines.length };
}
