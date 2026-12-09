import { useEffect, useRef, useState } from "react";

/**
 * Hands-free listening for languages no browser recognises (Chhattisgarhi, Bhojpuri…) and for
 * offline speech. While `active`, the microphone is open and each sentence is cut out by
 * loudness: it starts when someone speaks and ends after a short pause. The sentence is handed
 * over as a 16 kHz mono WAV clip. The mic is released when not active.
 *
 * `paused` (the app is speaking, or still handling the last sentence) keeps the mic open but
 * ignores what it hears: reopening the mic for every sentence costs time and resets the noise level.
 */

const RATE = 16_000;
const PREROLL_MS = 400; // Kept from before speech starts, so the first syllable isn't cut.
const END_SILENCE_MS = 800; // A pause this long ends the sentence.
const MIN_SPEECH_MS = 350; // Shorter bursts (a cough, a horn) are dropped.
const MAX_CLIP_MS = 15_000;

function downsample(input: Float32Array, fromRate: number): Float32Array {
  if (fromRate === RATE) return input.slice();
  const ratio = fromRate / RATE;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i += 1) {
    // Average the samples that fall into this output sample (a cheap low-pass).
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j += 1) sum += input[j];
    out[i] = end > start ? sum / (end - start) : 0;
  }
  return out;
}

function encodeWav(chunks: Float32Array[]): Blob {
  const length = chunks.reduce((n, c) => n + c.length, 0);
  const buffer = new ArrayBuffer(44 + length * 2);
  const view = new DataView(buffer);
  const text = (offset: number, s: string) => [...s].forEach((ch, i) => view.setUint8(offset + i, ch.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, length * 2, true);
  let offset = 44;
  for (const chunk of chunks) {
    for (let i = 0; i < chunk.length; i += 1, offset += 2) {
      const s = Math.max(-1, Math.min(1, chunk[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
  }
  return new Blob([buffer], { type: "audio/wav" });
}

export const clipListenerSupported = (): boolean =>
  typeof window !== "undefined" &&
  !!navigator.mediaDevices?.getUserMedia &&
  ("AudioContext" in window || "webkitAudioContext" in window);

export function useClipListener(active: boolean, onClip: (wav: Blob) => void, paused = false) {
  /** Someone is speaking right now (for the "hearing…" bubble). */
  const [hearing, setHearing] = useState(false);
  const [error, setError] = useState<"not-allowed" | null>(null);
  const onClipRef = useRef(onClip);
  onClipRef.current = onClip;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    if (!active || !clipListenerSupported()) return;
    let closed = false;
    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;
    let node: ScriptProcessorNode | null = null;

    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true, channelCount: 1 },
        });
      } catch {
        setError("not-allowed");
        return;
      }
      if (closed) return stream.getTracks().forEach((t) => t.stop());
      setError(null);
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new Ctx();
      const source = ctx.createMediaStreamSource(stream);
      node = ctx.createScriptProcessor(4096, 1, 1);
      const frameMs = (4096 / ctx.sampleRate) * 1000; // ≈85 ms at 48 kHz
      const preroll: Float32Array[] = [];
      let clip: Float32Array[] = [];
      let speaking = false;
      let speechMs = 0;
      let silenceMs = 0;
      let clipMs = 0;
      // Background noise level. It drops at once to a quieter frame and rises slowly, also while
      // "speaking": in a room that is never quiet (fan, traffic) every frame would otherwise count
      // as speech, and a sentence would only end at MAX_CLIP_MS.
      let floor = 0.005;
      let wasPaused = false;

      const finish = () => {
        if (speechMs >= MIN_SPEECH_MS) onClipRef.current(encodeWav(clip));
        clip = [];
        speaking = false;
        speechMs = silenceMs = clipMs = 0;
        setHearing(false);
      };

      node.onaudioprocess = (e) => {
        const input = e.inputBuffer.getChannelData(0);
        let sum = 0;
        for (let i = 0; i < input.length; i += 1) sum += input[i] * input[i];
        const rms = Math.sqrt(sum / input.length);
        floor = rms < floor ? rms : floor * (speaking ? 0.995 : 0.98) + rms * (speaking ? 0.005 : 0.02);
        if (pausedRef.current) {
          // Drop what is heard (the app's own voice, or speech while busy); start clean after.
          if (!wasPaused && speaking) {
            clip = [];
            speaking = false;
            speechMs = silenceMs = clipMs = 0;
            setHearing(false);
          }
          wasPaused = true;
          preroll.length = 0;
          return;
        }
        wasPaused = false;
        const loud = rms > Math.max(0.01, floor * 3);
        const frame = downsample(input, ctx!.sampleRate);

        if (!speaking) {
          preroll.push(frame);
          while (preroll.length * frameMs > PREROLL_MS) preroll.shift();
          if (loud) {
            speaking = true;
            clip = preroll.splice(0);
            clipMs = clip.length * frameMs;
            speechMs = frameMs;
            silenceMs = 0;
            setHearing(true);
          }
          return;
        }
        clip.push(frame);
        clipMs += frameMs;
        if (loud) {
          speechMs += frameMs;
          silenceMs = 0;
        } else {
          silenceMs += frameMs;
        }
        if (silenceMs >= END_SILENCE_MS || clipMs >= MAX_CLIP_MS) finish();
      };
      source.connect(node);
      // Some browsers only run the processor when it is connected to an output; it outputs silence.
      node.connect(ctx.destination);
    };
    void start();

    return () => {
      closed = true;
      if (node) node.onaudioprocess = null;
      node?.disconnect();
      void ctx?.close();
      stream?.getTracks().forEach((t) => t.stop());
      setHearing(false);
    };
  }, [active]);

  return { hearing, error, supported: clipListenerSupported() };
}
