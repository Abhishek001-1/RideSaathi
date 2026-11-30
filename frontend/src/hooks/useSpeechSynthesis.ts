import { useCallback, useEffect, useState } from "react";

const synth = (): SpeechSynthesis | null => ("speechSynthesis" in window ? window.speechSynthesis : null);

function findVoice(voices: SpeechSynthesisVoice[], locale: string): SpeechSynthesisVoice | undefined {
  const lc = locale.toLowerCase();
  const base = lc.split("-")[0];
  return (
    voices.find((v) => v.lang.toLowerCase() === lc) ??
    voices.find((v) => v.lang.toLowerCase().replace("_", "-").startsWith(base + "-")) ??
    voices.find((v) => v.lang.toLowerCase() === base)
  );
}

export interface SpeakResult {
  /** False when the device has no voice for this language (the screen must be shown instead). */
  hasVoice: boolean;
}

/** Text-to-speech with per-language voice lookup and a "speaking" flag (used to pause the mic). */
export function useSpeechSynthesis() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => synth()?.getVoices() ?? []);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    const s = synth();
    if (!s) return;
    const update = () => setVoices(s.getVoices());
    update();
    s.addEventListener("voiceschanged", update);
    return () => s.removeEventListener("voiceschanged", update);
  }, []);

  const hasVoiceFor = useCallback((locale: string) => Boolean(findVoice(voices, locale)), [voices]);

  const speak = useCallback(
    (text: string, locale: string, opts: { rate?: number; volume?: number; onEnd?: () => void } = {}): SpeakResult => {
      const s = synth();
      if (!s || !text) {
        opts.onEnd?.();
        return { hasVoice: false };
      }
      s.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const voice = findVoice(voices, locale);
      if (voice) utterance.voice = voice;
      utterance.lang = locale;
      utterance.rate = opts.rate ?? 0.95;
      if (opts.volume !== undefined) utterance.volume = opts.volume;
      const done = () => {
        setSpeaking(false);
        opts.onEnd?.();
      };
      utterance.onend = done;
      utterance.onerror = done;
      setSpeaking(true);
      s.speak(utterance);
      return { hasVoice: Boolean(voice) };
    },
    [voices],
  );

  const cancel = useCallback(() => {
    synth()?.cancel();
    setSpeaking(false);
  }, []);

  return { supported: synth() !== null, speak, cancel, speaking, hasVoiceFor, voicesReady: voices.length > 0 };
}
