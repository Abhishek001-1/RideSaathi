import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { LangCode } from "../api/types";
import { useSpeechSynthesis, type VoicePref } from "../hooks/useSpeechSynthesis";
import { localeOf } from "../utils/languages";
import { cloudVoiceFor, voiceClip } from "./guideVoice";

/**
 * The mascot's one voice, used by every screen it talks on (the hello screen and the setup
 * guide), so it always sounds like the same character: the server's guide voice (/api/voice),
 * and when that can't be had, the phone's voice with the same pitch and speed everywhere.
 */

// Only when the server's voice can't be had: the phone's highest, brightest voice.
const PHONE_VOICE: VoicePref = { style: "female", chosen: {} };
const phonePitch = (lang: LangCode) => (lang === "en" ? 1.5 : 1.3);

/** What counts as the first tap that lets the page make sound. */
const GESTURES = ["pointerdown", "keydown"] as const;

// --- Muted, shared by every screen the mascot is on ---------------------------------------

const MUTED_KEY = "rs.mascotMuted";
let muted = sessionStorage.getItem(MUTED_KEY) === "1";
const listeners = new Set<() => void>();

export function setMascotMuted(next: boolean) {
  if (next === muted) return;
  muted = next;
  sessionStorage.setItem(MUTED_KEY, next ? "1" : "0");
  listeners.forEach((l) => l());
}

export const isMascotMuted = () => muted;

export function useMascotMuted(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => muted,
  );
}

// --- On hold ("Ana hold" / "Ana start"), shared by every screen the mascot is on -----------

let held = false;
const heldListeners = new Set<() => void>();

/** "Ana hold": she stops mid-sentence and says nothing until "Ana start". */
export function setAnaHeld(next: boolean) {
  if (next === held) return;
  held = next;
  heldListeners.forEach((l) => l());
}

export const isAnaHeld = () => held;

export function useAnaHeld(): boolean {
  return useSyncExternalStore(
    (l) => {
      heldListeners.add(l);
      return () => heldListeners.delete(l);
    },
    () => held,
  );
}

// --- How loud she is right now (for her mouth) ---------------------------------------------

/** Loudness frames per second in a clip's envelope. */
const ENV_RATE = 40;
const envelopes = new Map<string, Promise<Float32Array | null>>();

/**
 * How loud a clip is over time, 0..1 per frame: decoded on the side, so the clip itself still
 * plays straight to the speakers (and the browser's echo cancellation still knows it's hers).
 */
function envelopeOf(url: string): Promise<Float32Array | null> {
  let env = envelopes.get(url);
  if (!env) {
    env = (async () => {
      if (typeof OfflineAudioContext === "undefined") return null;
      const bytes = await (await fetch(url)).arrayBuffer();
      const audio = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(bytes);
      const data = audio.getChannelData(0);
      const step = Math.max(1, Math.round(audio.sampleRate / ENV_RATE));
      const frames = new Float32Array(Math.ceil(data.length / step));
      for (let f = 0; f < frames.length; f++) {
        let sum = 0;
        const end = Math.min(data.length, (f + 1) * step);
        for (let i = f * step; i < end; i++) sum += data[i] * data[i];
        frames[f] = Math.sqrt(sum / Math.max(1, end - f * step));
      }
      // Loud for her = 1: scale by a near-peak frame, so one click doesn't make the rest tiny.
      const sorted = Array.from(frames).filter((v) => v > 0).sort((a, b) => a - b);
      const peak = sorted[Math.floor(sorted.length * 0.95)] || 1;
      for (let f = 0; f < frames.length; f++) {
        const v = Math.min(1, frames[f] / peak);
        frames[f] = v < 0.08 ? 0 : Math.sqrt(v);
      }
      return frames;
    })().catch(() => null);
    envelopes.set(url, env);
  }
  return env;
}

/** The clip she's playing now, and its loudness once worked out. */
let playing: { clip: HTMLAudioElement; env: Float32Array | null } | null = null;

/**
 * How wide her mouth should be now, 0..1, from how loud her voice is at this moment; null when
 * it can't be known (the phone's voice, or the clip still being measured): the mouth then loops.
 */
export function anaMouthLevel(): number | null {
  if (!playing?.env || playing.clip.paused) return null;
  const f = Math.floor(playing.clip.currentTime * ENV_RATE);
  return playing.env[Math.min(f, playing.env.length - 1)] ?? 0;
}

function measure(clip: HTMLAudioElement, url: string) {
  const now = { clip, env: null as Float32Array | null };
  playing = now;
  void envelopeOf(url).then((env) => {
    now.env = env;
  });
}

// --- Speaking ----------------------------------------------------------------------------

export function useMascotVoice() {
  const tts = useSpeechSynthesis();
  const ttsRef = useRef(tts);
  ttsRef.current = tts;
  const [speaking, setSpeaking] = useState(false);
  const sayId = useRef(0);
  const clipRef = useRef<HTMLAudioElement | null>(null);
  /** Ends the current line now and runs what was to come after it. */
  const finishRef = useRef<(() => void) | null>(null);

  const stopClip = () => {
    clipRef.current?.pause();
    if (playing?.clip === clipRef.current) playing = null;
    clipRef.current = null;
  };

  /** Silence it, and forget what was to come after the line. */
  const hush = useCallback(() => {
    sayId.current += 1;
    finishRef.current = null;
    stopClip();
    ttsRef.current.cancel();
    setSpeaking(false);
  }, []);

  /** Cut the line short ("stop"), then carry on as if it had ended (listen for the answer). */
  const skip = useCallback(() => {
    const finish = finishRef.current;
    stopClip();
    ttsRef.current.cancel();
    if (finish) finish();
    else setSpeaking(false);
  }, []);

  /**
   * Say a line, then run `after` (straight away when muted). `recorded` is a ready-made clip of
   * the line (like the hello's cartoon voice): played instead of the server's voice.
   */
  const say = useCallback((text: string, lang: LangCode, after?: () => void, recorded?: string) => {
    const id = ++sayId.current;
    stopClip();
    ttsRef.current.cancel();
    // On hold: say nothing, and don't go on either ("Ana start" asks the question again).
    if (isAnaHeld()) {
      finishRef.current = null;
      setSpeaking(false);
      return;
    }
    const cloud = cloudVoiceFor(lang);
    if (isMascotMuted() || (!recorded && !cloud && !ttsRef.current.supported)) {
      finishRef.current = null;
      setSpeaking(false);
      after?.();
      return;
    }
    const current = () => id === sayId.current;
    let ended = false;
    let fellBack = false;
    let timer = 0;
    const end = () => {
      if (ended || !current()) return;
      ended = true;
      finishRef.current = null;
      window.clearTimeout(timer);
      clipRef.current = null;
      setSpeaking(false);
      after?.();
    };
    finishRef.current = end;
    // Players don't always report the end: never wait forever.
    const giveUpAfter = (ms: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(end, ms);
    };
    const viaPhone = () => {
      if (!current() || ended || fellBack) return;
      fellBack = true;
      clipRef.current = null;
      if (!ttsRef.current.supported) return end();
      giveUpAfter(2500 + text.length * 120);
      ttsRef.current.speak(text, localeOf(lang), { pref: PHONE_VOICE, pitch: phonePitch(lang), rate: 1, onEnd: end });
    };
    setSpeaking(true);
    if (!recorded && !cloud) return viaPhone();

    giveUpAfter(7000); // fetching the clip
    const source = recorded ? Promise.resolve<string | null>(recorded) : voiceClip(text, lang);
    void source.then((url) => {
      if (!current() || ended) return;
      if (!url) return viaPhone();
      const clip = new Audio(url);
      clipRef.current = clip;
      measure(clip, url);
      let waitingForTap = false;
      clip.onended = end;
      clip.onerror = viaPhone;
      clip.onloadedmetadata = () => {
        if (!waitingForTap && Number.isFinite(clip.duration)) giveUpAfter(clip.duration * 1000 + 2000);
      };
      giveUpAfter(20_000);
      clip.play().catch((err: unknown) => {
        if (!current() || ended) return;
        if ((err as DOMException | undefined)?.name !== "NotAllowedError") return viaPhone();
        // Browsers block sound until the first tap on the page: play it on the first tap or key
        // press anywhere (not only on the speaker), or as soon as the microphone is allowed
        // (some browsers, like Safari, let sound play from then on).
        waitingForTap = true;
        window.clearTimeout(timer);
        setSpeaking(false);
        let micPerm: PermissionStatus | null = null;
        const stopWaiting = () => {
          GESTURES.forEach((g) => window.removeEventListener(g, onGesture, true));
          if (micPerm) micPerm.onchange = null;
        };
        const started = () => {
          stopWaiting();
          waitingForTap = false;
          setSpeaking(true);
          giveUpAfter(Number.isFinite(clip.duration) ? clip.duration * 1000 + 2000 : 20_000);
        };
        const onGesture = () => {
          if (!current() || ended) return stopWaiting();
          started();
          clip.play().catch(viaPhone);
        };
        GESTURES.forEach((g) => window.addEventListener(g, onGesture, true));
        navigator.permissions
          ?.query({ name: "microphone" as PermissionName })
          .then((perm) => {
            micPerm = perm;
            perm.onchange = () => {
              if (perm.state !== "granted") return;
              if (!current() || ended) return stopWaiting();
              // Still blocked here (most of Chrome): keep waiting for the first tap.
              clip.play().then(started, () => undefined);
            };
          })
          .catch(() => undefined);
      });
    });
  }, []);

  // Muted by voice or button on any screen: stop mid-sentence, but still carry on.
  const isMuted = useMascotMuted();
  useEffect(() => {
    if (isMuted) skip();
  }, [isMuted, skip]);

  // "Ana hold": stop mid-sentence and forget what was to come after it.
  const isHeld = useAnaHeld();
  useEffect(() => {
    if (isHeld) hush();
  }, [isHeld, hush]);

  // Don't keep talking over the next screen.
  useEffect(
    () => () => {
      sayId.current += 1;
      clipRef.current?.pause();
      ttsRef.current.cancel();
    },
    [],
  );

  return { say, skip, hush, speaking, supported: tts.supported, ttsRef };
}
