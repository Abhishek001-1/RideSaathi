import { useCallback, useEffect, useState } from "react";
import type { LangCode } from "../api/types";
import { cloudVoiceFor, voiceClip } from "../audio/guideVoice";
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

/** The server's voice playing now (used when the device has none for the language). */
let cloudAudio: HTMLAudioElement | null = null;
/** Bumped by every speak/cancel, so a clip that arrives late doesn't play over newer speech. */
let generation = 0;

function stopCloud() {
  if (!cloudAudio) return;
  cloudAudio.onended = cloudAudio.onerror = null;
  cloudAudio.pause();
  cloudAudio = null;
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

  /** The device has a voice for it, or the server can speak it. */
  const hasVoiceFor = useCallback(
    (locale: string) =>
      voicesForLocale(voices, locale).length > 0 || cloudVoiceFor(locale.split("-")[0].toLowerCase() as LangCode),
    [voices],
  );
  const voicesFor = useCallback((locale: string) => voicesForLocale(voices, locale), [voices]);

  const speak = useCallback(
    (
      text: string,
      locale: string,
      opts: { rate?: number; pitch?: number; volume?: number; onEnd?: () => void; pref?: VoicePref } = {},
    ): SpeakResult => {
      const s = synth();
      const pref = opts.pref ?? loadVoicePref();
      const mine = (generation += 1);
      stopCloud();
      s?.cancel();
      if (!text) {
        opts.onEnd?.();
        return { hasVoice: false };
      }
      const { voice, pitch } = s ? pickVoice(voices, locale, pref) : { voice: undefined, pitch: 1 };
      // No voice on this device for the language (often Gujarati, Odia, Malayalam…): have the
      // server say it instead. The voice list loads late, so only once it's known to be missing.
      const cloudLang = locale.split("-")[0].toLowerCase() as LangCode;
      if (!voice && (voices.length > 0 || !s) && cloudVoiceFor(cloudLang)) {
        const done = () => {
          if (mine === generation) setSpeaking(false);
          opts.onEnd?.();
        };
        setSpeaking(true);
        const gender = pref.style === "male" ? "male" : "female";
        void voiceClip(text, cloudLang, { ride: gender }).then((url) => {
          if (mine !== generation) return opts.onEnd?.();
          if (!url) return done();
          const audio = new Audio(url);
          cloudAudio = audio;
          if (opts.volume !== undefined) audio.volume = opts.volume;
          audio.playbackRate = opts.rate ?? 1;
          audio.onended = audio.onerror = () => {
            if (cloudAudio === audio) cloudAudio = null;
            done();
          };
          audio.play().catch(() => audio.onended?.(new Event("ended")));
        });
        return { hasVoice: true };
      }
      if (!s) {
        opts.onEnd?.();
        return { hasVoice: false };
      }
      const utterance = new SpeechSynthesisUtterance(text);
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
    generation += 1;
    stopCloud();
    synth()?.cancel();
    setSpeaking(false);
  }, []);

  return {
    supported: synth() !== null || typeof Audio !== "undefined",
    speak,
    cancel,
    speaking,
    hasVoiceFor,
    voicesFor,
    voicesReady: voices.length > 0,
  };
}
