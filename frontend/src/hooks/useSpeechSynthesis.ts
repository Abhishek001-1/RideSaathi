import { useCallback, useEffect, useState } from "react";
import { KEYS, storage } from "../utils/storage";

const synth = (): SpeechSynthesis | null => ("speechSynthesis" in window ? window.speechSynthesis : null);

export type VoiceStyle = "auto" | "female" | "male";
export type VoiceGender = "female" | "male";

/** Which voice the app speaks with. Kept on this device: every phone has different voices. */
export interface VoicePref {
  style: VoiceStyle;
  /** A voice picked by hand, per language ("hi", "kn"…): its voiceURI. */
  chosen: Record<string, string>;
}

const DEFAULT_PREF: VoicePref = { style: "auto", chosen: {} };

export const loadVoicePref = (): VoicePref => ({ ...DEFAULT_PREF, ...storage.get<Partial<VoicePref>>(KEYS.voice, {}) });
export const saveVoicePref = (pref: VoicePref) => storage.set(KEYS.voice, pref);

// Browsers don't say whether a voice is male or female, so go by its name. These are the
// Indian-language and Indian-English voices of Windows/Edge, macOS/iOS and Amazon.
const FEMALE = new RegExp(
  "\\b(female|woman|swara|kalpana|heera|neerja|lekha|veena|aditi|raveena|kajal|sapna|pallavi|shruti|" +
    "tanishaa|aarohi|dhwani|sobhana|vaani|gul|subhasini|yashica|ananya|kavya|ishita|priya|sangeeta)\\b",
);
const MALE = new RegExp(
  "\\b(male|man|hemant|madhur|prabhat|ravi|rishi|gagan|valluvar|mohan|bashkar|manohar|niranjan|midhun|" +
    "ojas|salman|sukant|priyom|aarav|kunal|arjun|rohan)\\b",
);

export function voiceGender(voice: SpeechSynthesisVoice): VoiceGender | null {
  const name = voice.name.toLowerCase();
  if (FEMALE.test(name)) return "female";
  if (MALE.test(name)) return "male";
  // Chrome's own "Google हिन्दी" etc. are female voices ("Google UK English Male" is caught above).
  if (name.startsWith("google ")) return "female";
  return null;
}

/** Voices for a language, the exact locale first. */
export function voicesForLocale(voices: SpeechSynthesisVoice[], locale: string): SpeechSynthesisVoice[] {
  const lc = locale.toLowerCase();
  const base = lc.split("-")[0];
  const norm = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace("_", "-");
  const exact = voices.filter((v) => norm(v) === lc);
  const near = voices.filter((v) => norm(v) !== lc && (norm(v).startsWith(base + "-") || norm(v) === base));
  return [...exact, ...near];
}

interface Pick {
  voice?: SpeechSynthesisVoice;
  /** Raised or lowered when no voice of the wanted kind exists, to sound closer to it. */
  pitch: number;
}

function pickVoice(voices: SpeechSynthesisVoice[], locale: string, pref: VoicePref): Pick {
  const candidates = voicesForLocale(voices, locale);
  const chosenURI = pref.chosen[locale.toLowerCase().split("-")[0]];
  const chosen = chosenURI ? candidates.find((v) => v.voiceURI === chosenURI) : undefined;
  if (chosen) return { voice: chosen, pitch: 1 };
  if (pref.style === "auto") return { voice: candidates[0], pitch: 1 };
  const match = candidates.find((v) => voiceGender(v) === pref.style);
  if (match) return { voice: match, pitch: 1 };
  // No such voice on this phone: bend the pitch of the default one (only if it isn't
  // already known to be of that kind).
  const fallback = candidates[0];
  const known = fallback ? voiceGender(fallback) : null;
  const pitch = known === pref.style ? 1 : pref.style === "female" ? 1.3 : 0.75;
  return { voice: fallback, pitch };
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

  const hasVoiceFor = useCallback((locale: string) => voicesForLocale(voices, locale).length > 0, [voices]);
  const voicesFor = useCallback((locale: string) => voicesForLocale(voices, locale), [voices]);

  const speak = useCallback(
    (
      text: string,
      locale: string,
      opts: { rate?: number; pitch?: number; volume?: number; onEnd?: () => void; pref?: VoicePref } = {},
    ): SpeakResult => {
      const s = synth();
      if (!s || !text) {
        opts.onEnd?.();
        return { hasVoice: false };
      }
      s.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const { voice, pitch } = pickVoice(voices, locale, opts.pref ?? loadVoicePref());
      if (voice) utterance.voice = voice;
      utterance.lang = locale;
      utterance.rate = opts.rate ?? 0.95;
      utterance.pitch = opts.pitch ?? pitch;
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

  return {
    supported: synth() !== null,
    speak,
    cancel,
    speaking,
    hasVoiceFor,
    voicesFor,
    voicesReady: voices.length > 0,
  };
}
