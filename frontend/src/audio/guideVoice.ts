import type { LangCode } from "../api/types";

/**
 * The setup guide's cute voice, made on the server (/api/voice) because phones only have adult
 * voices. Clips are kept for the session, and lines the guide is about to say are fetched ahead,
 * so it answers without a pause. When the server can't make one (offline, a language with no
 * voice), the caller speaks with the phone's voice instead.
 */

/** Languages the server has a guide voice for (no Punjabi voice exists). Mirrors backend/app/services/voice.py. */
const CLOUD_LANGS = new Set<LangCode>(["en", "hi", "kn", "ta", "te", "bn", "mr", "gu", "ml", "ur"]);

const TIMEOUT_MS = 5000;
const clips = new Map<string, Promise<string | null>>();
/** The server said the voice is switched off: stop asking for this session. */
let switchedOff = false;

export const cloudVoiceFor = (lang: LangCode): boolean => !switchedOff && CLOUD_LANGS.has(lang);

/** "guide": the setup guide's cute voice. "ride": a plain adult voice (female or male). */
export type CloudStyle = "guide" | { ride: "female" | "male" };

async function load(text: string, lang: LangCode, style: CloudStyle): Promise<string | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch("/api/voice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        style === "guide" ? { text, lang } : { text, lang, style: "ride", gender: style.ride },
      ),
      signal: controller.signal,
    });
    if (!response.ok) {
      if (response.status === 503) {
        const body = await response.json().catch(() => null);
        if (body?.error?.code === "voice_off") switchedOff = true;
      }
      return null;
    }
    return URL.createObjectURL(await response.blob());
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/** An object URL for the line in the cute voice, or null when it can't be had. */
export function voiceClip(text: string, lang: LangCode, style: CloudStyle = "guide"): Promise<string | null> {
  if (!cloudVoiceFor(lang)) return Promise.resolve(null);
  const key = `${style === "guide" ? "guide" : style.ride}|${lang}|${text}`;
  let clip = clips.get(key);
  if (!clip) {
    clip = load(text, lang, style);
    clips.set(key, clip);
    // A failure isn't remembered: the next try may be back online.
    void clip.then((url) => {
      if (!url) clips.delete(key);
    });
  }
  return clip;
}

/** Fetch lines ahead of time, a few at once. */
export function prefetchVoice(lines: string[], lang: LangCode): void {
  if (!cloudVoiceFor(lang)) return;
  const queue = [...new Set(lines)];
  const worker = async () => {
    for (let text = queue.shift(); text !== undefined; text = queue.shift()) await voiceClip(text, lang);
  };
  for (let i = 0; i < 3; i += 1) void worker();
}
