import { useCallback, useEffect, useRef, useState } from "react";
import { FeatureExtractor, isSpeechFrame, isWhisperFrame, summarize, type FrameFeatures, type VoiceSample } from "../audio/voiceprint";

const FRAME_SIZE = 2048;
const HOP_MS = 32;
/** A speech frame must also be this much louder than the background (dB). */
const ABOVE_NOISE_DB = 8;
/** Whispers are quieter, so they need to stand out less (they still need the speech band). */
const WHISPER_ABOVE_NOISE_DB = 6;
/** Frames quieter than this (dBFS) are never speech. */
const MIN_SPEECH_DB = -55;
const MIN_WHISPER_DB = -60;

export type MonitorState = "off" | "starting" | "on" | "failed";

export interface Segment {
  /** Voice summary of the speech since the last take, or null if there was none. */
  sample: VoiceSample | null;
  /** Frames that looked like someone speaking. */
  speechFrames: number;
  /** Frames that looked like someone whispering (no pitch, so not in `sample`). */
  whisperFrames: number;
  /** Frames analysed (speech or not). */
  frames: number;
}

/**
 * A noise-suppressed microphone stream analysed frame by frame:
 * - which frames are speech (pitched, in the vowel band, louder than the background),
 * - the voice summary of each sentence, for telling the owner from the driver.
 *
 * The same stream's track can be handed to speech recognition on browsers that accept one
 * (Chrome desktop / Edge 135+), so recognition also gets the noise suppression.
 * Frames are only collected while `collecting` is true (not while the app itself speaks).
 */
export function useVoiceMonitor(enabled: boolean, collecting: boolean) {
  const [state, setState] = useState<MonitorState>("off");
  const [track, setTrack] = useState<MediaStreamTrack | null>(null);
  /** Rough input level 0..1 for meters. */
  const [level, setLevel] = useState(0);

  const speechRef = useRef<FrameFeatures[]>([]);
  const whisperRef = useRef(0);
  const allFramesRef = useRef(0);
  const speechTimesRef = useRef<number[]>([]);
  const startedAtRef = useRef(0);
  const collectingRef = useRef(collecting);
  collectingRef.current = collecting;

  useEffect(() => {
    if (!enabled) {
      setState("off");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === "undefined") {
      setState("failed");
      return;
    }
    let cancelled = false;
    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;
    let timer: number | null = null;
    setState("starting");

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true, channelCount: 1 },
        });
        if (cancelled) return;
        ctx = new AudioContext();
        await ctx.resume().catch(() => undefined);
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = FRAME_SIZE;
        // Keep the graph pulled without playing anything back.
        const mute = ctx.createGain();
        mute.gain.value = 0;
        source.connect(analyser);
        analyser.connect(mute);
        mute.connect(ctx.destination);

        const extractor = new FeatureExtractor(ctx.sampleRate, FRAME_SIZE);
        const buf = new Float32Array(FRAME_SIZE);
        let noiseDb = -60;
        let levelTick = 0;
        startedAtRef.current = performance.now();
        timer = window.setInterval(() => {
          analyser.getFloatTimeDomainData(buf);
          const f = extractor.analyze(buf);
          // Background level: follows quiet frames quickly, rises slowly.
          noiseDb = f.rmsDb < noiseDb ? f.rmsDb : noiseDb + 0.05;
          levelTick += 1;
          if (levelTick % 4 === 0) setLevel(Math.max(0, Math.min(1, (f.rmsDb + 60) / 50)));
          if (!collectingRef.current) return;
          allFramesRef.current += 1;
          if (isSpeechFrame(f) && f.rmsDb > noiseDb + ABOVE_NOISE_DB && f.rmsDb > MIN_SPEECH_DB) {
            speechRef.current.push(f);
            const now = performance.now();
            speechTimesRef.current.push(now);
            while (speechTimesRef.current.length && now - speechTimesRef.current[0] > 10_000) speechTimesRef.current.shift();
          } else if (isWhisperFrame(f) && f.rmsDb > noiseDb + WHISPER_ABOVE_NOISE_DB && f.rmsDb > MIN_WHISPER_DB) {
            // Counted only for "was anyone speaking?". Kept out of the voice summary (it has no
            // pitch, and its spectrum would skew who-is-speaking) and out of speechTimes (the
            // recogniser may legitimately miss a whisper; that is not a microphone conflict).
            whisperRef.current += 1;
          }
        }, HOP_MS);
        setTrack(stream.getAudioTracks()[0] ?? null);
        setState("on");
      } catch {
        if (!cancelled) setState("failed");
      }
    })();

    return () => {
      cancelled = true;
      if (timer !== null) window.clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
      void ctx?.close().catch(() => undefined);
      speechRef.current = [];
      whisperRef.current = 0;
      allFramesRef.current = 0;
      speechTimesRef.current = [];
      setTrack(null);
      setLevel(0);
    };
  }, [enabled]);

  /** Speech heard since the last call, summarised; clears the buffer. */
  const takeSegment = useCallback((): Segment => {
    const frames = speechRef.current;
    const seg = {
      sample: summarize(frames),
      speechFrames: frames.length,
      whisperFrames: whisperRef.current,
      frames: allFramesRef.current,
    };
    speechRef.current = [];
    whisperRef.current = 0;
    allFramesRef.current = 0;
    return seg;
  }, []);

  /** Speech frames collected since the last take (without taking them). */
  const speechCount = useCallback(() => speechRef.current.length, []);

  /** Drop anything collected so far (e.g. the app's own voice). */
  const discard = useCallback(() => {
    speechRef.current = [];
    whisperRef.current = 0;
    allFramesRef.current = 0;
  }, []);

  /** Seconds of speech heard in the last `ms` milliseconds. */
  const recentSpeechSeconds = useCallback((ms: number) => {
    const now = performance.now();
    return (speechTimesRef.current.filter((t) => now - t <= ms).length * HOP_MS) / 1000;
  }, []);

  /** True once the monitor has run long enough to trust its "no speech" judgement. */
  const warm = useCallback(() => state === "on" && performance.now() - startedAtRef.current > 2000, [state]);

  return { state, track, level, takeSegment, speechCount, discard, recentSpeechSeconds, warm };
}
