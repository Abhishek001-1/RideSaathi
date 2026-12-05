/**
 * On-device voiceprint: tells the phone's owner (the passenger) apart from anyone
 * else (the driver), with no network and no model download.
 *
 * Each ~43 ms audio frame gives:
 *  - 12 MFCCs (the shape of the voice's spectrum, which differs between people), and
 *  - the pitch (fundamental frequency), found by normalised autocorrelation.
 * A sentence is summarised by its average MFCCs and median pitch over voiced frames.
 * The owner's profile is the mean and spread of those summaries over a short
 * recording. A new sentence is scored by how many "spreads" it sits from the
 * profile; once the driver has spoken, the nearer of the two voices wins.
 *
 * This is a lightweight heuristic, not a security feature: it works best in a quiet
 * moment and can be corrected with the You | Driver switch.
 */

export const N_MFCC = 12;
const N_MEL = 26;
const MEL_LOW_HZ = 100;
const MEL_HIGH_HZ = 7000;
const PITCH_MIN_HZ = 70;
const PITCH_MAX_HZ = 400;
/** Normalised autocorrelation above this counts as voiced (periodic) sound. */
export const VOICED_CLARITY = 0.5;

export interface FrameFeatures {
  /** Frame loudness in dBFS. */
  rmsDb: number;
  /** Pitch in Hz, or null when the frame is not voiced. */
  f0: number | null;
  clarity: number;
  /** Share of energy in the 300–3400 Hz speech band (vowels live here; engine hum does not). */
  speechBand: number;
  mfcc: number[];
}

/** Below this share of speech-band energy, a pitched sound is a hum (engine), not a voice. */
export const MIN_SPEECH_BAND = 0.35;

/** A frame of someone speaking: periodic (pitched) and with its energy where vowels are. */
export const isSpeechFrame = (f: FrameFeatures) => f.f0 !== null && f.speechBand >= MIN_SPEECH_BAND;

/**
 * Whispered speech has no pitch (the vocal cords don't vibrate), so it never passes
 * `isSpeechFrame`. A whisper still shapes its breath noise with the mouth, so much of
 * its energy stays in the speech band, unlike engine hum and wind (mostly below 300 Hz).
 * The caller must also require the frame to stand out from the background level.
 */
export const MIN_WHISPER_BAND = 0.3;
export const isWhisperFrame = (f: FrameFeatures) => f.f0 === null && f.speechBand >= MIN_WHISPER_BAND;

/** One sentence (or one enrolment chunk) summarised. */
export interface VoiceSample {
  mfcc: number[];
  /** Natural log of the median pitch, or null if no voiced frames. */
  logF0: number | null;
  frames: number;
}

export interface VoiceProfile {
  version: 1;
  mean: number[];
  std: number[];
  logF0: number;
  logF0Std: number;
  samples: number;
  /** Voiced frames per enrolment chunk; longer sentences average out more, so spreads shrink. */
  chunkFrames: number;
  createdAt: string;
}

/** Voiced frames per enrolment chunk (~0.8 s). */
export const CHUNK_FRAMES = 25;

export type VoiceVerdict = "passenger" | "driver" | null;

const hz2mel = (hz: number) => 2595 * Math.log10(1 + hz / 700);
const mel2hz = (mel: number) => 700 * (10 ** (mel / 2595) - 1);

/** In-place iterative radix-2 FFT. `re`/`im` length must be a power of two. */
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k += 1) {
        const a = i + k;
        const b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
}

/** Per-frame features for one sample rate and frame size (precomputes the filters). */
export class FeatureExtractor {
  private readonly window: Float64Array;
  private readonly filters: { start: number; peak: number; end: number }[];
  private readonly dct: number[][];
  private readonly re: Float64Array;
  private readonly im: Float64Array;
  private readonly decim: number;

  constructor(
    private readonly sampleRate: number,
    private readonly frameSize = 2048,
  ) {
    this.window = new Float64Array(frameSize);
    for (let i = 0; i < frameSize; i += 1) this.window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (frameSize - 1));
    this.re = new Float64Array(frameSize);
    this.im = new Float64Array(frameSize);

    const binHz = sampleRate / frameSize;
    const lo = hz2mel(MEL_LOW_HZ);
    const hi = hz2mel(Math.min(MEL_HIGH_HZ, sampleRate / 2 - binHz));
    const edges = Array.from({ length: N_MEL + 2 }, (_, i) => Math.round(mel2hz(lo + ((hi - lo) * i) / (N_MEL + 1)) / binHz));
    this.filters = Array.from({ length: N_MEL }, (_, m) => ({ start: edges[m], peak: edges[m + 1], end: edges[m + 2] }));
    this.dct = Array.from({ length: N_MFCC }, (_, k) =>
      Array.from({ length: N_MEL }, (_, m) => Math.cos((Math.PI * (k + 1) * (m + 0.5)) / N_MEL)),
    );
    // Pitch is searched on a ~16 kHz copy to keep it cheap on phones.
    this.decim = Math.max(1, Math.round(sampleRate / 16000));
  }

  analyze(frame: Float32Array): FrameFeatures {
    const n = this.frameSize;
    let mean = 0;
    for (let i = 0; i < n; i += 1) mean += frame[i];
    mean /= n;
    let energy = 0;
    for (let i = 0; i < n; i += 1) energy += (frame[i] - mean) ** 2;
    const rms = Math.sqrt(energy / n);
    const rmsDb = 20 * Math.log10(rms + 1e-9);

    // MFCC: pre-emphasis, Hann window, power spectrum, mel filterbank, log, DCT.
    let prev = 0;
    for (let i = 0; i < n; i += 1) {
      const x = frame[i] - mean;
      this.re[i] = (x - 0.97 * prev) * this.window[i];
      this.im[i] = 0;
      prev = x;
    }
    fft(this.re, this.im);
    const binHz = this.sampleRate / n;
    let band = 0;
    let total = 0;
    for (let b = Math.ceil(80 / binHz); b <= Math.min(n / 2, Math.floor(8000 / binHz)); b += 1) {
      const p = this.re[b] ** 2 + this.im[b] ** 2;
      total += p;
      if (b * binHz >= 300 && b * binHz <= 3400) band += p;
    }
    const speechBand = total > 0 ? band / total : 0;
    const logMel = this.filters.map(({ start, peak, end }) => {
      let e = 0;
      for (let b = start; b < end; b += 1) {
        const w = b < peak ? (b - start) / Math.max(1, peak - start) : (end - b) / Math.max(1, end - peak);
        e += w * (this.re[b] ** 2 + this.im[b] ** 2);
      }
      return Math.log(e + 1e-10);
    });
    const mfcc = this.dct.map((row) => row.reduce((acc, c, m) => acc + c * logMel[m], 0) / N_MEL);

    const { f0, clarity } = this.pitch(frame, mean);
    return { rmsDb, f0, clarity, speechBand, mfcc };
  }

  private pitch(frame: Float32Array, mean: number): { f0: number | null; clarity: number } {
    const d = this.decim;
    const fs = this.sampleRate / d;
    const len = Math.floor(this.frameSize / d);
    const y = new Float64Array(len);
    for (let i = 0; i < len; i += 1) {
      let s = 0;
      for (let j = 0; j < d; j += 1) s += frame[i * d + j] - mean;
      y[i] = s / d;
    }
    const minLag = Math.floor(fs / PITCH_MAX_HZ);
    const maxLag = Math.min(len - 1, Math.ceil(fs / PITCH_MIN_HZ));
    const r = new Float64Array(maxLag + 2);
    let best = 0;
    for (let lag = minLag; lag <= maxLag; lag += 1) {
      let xy = 0;
      let xx = 0;
      let yy = 0;
      for (let i = 0; i + lag < len; i += 1) {
        xy += y[i] * y[i + lag];
        xx += y[i] * y[i];
        yy += y[i + lag] * y[i + lag];
      }
      r[lag] = xy / Math.sqrt(xx * yy + 1e-12);
      if (r[lag] > best) best = r[lag];
    }
    if (best < VOICED_CLARITY) return { f0: null, clarity: best };
    // A periodic signal also correlates at 2×, 3× its period; take the shortest period
    // that is nearly as strong as the best, so a high voice isn't read an octave low.
    for (let lag = minLag + 1; lag < maxLag; lag += 1) {
      if (r[lag] >= 0.9 * best && r[lag] >= r[lag - 1] && r[lag] >= r[lag + 1]) {
        return { f0: fs / lag, clarity: best };
      }
    }
    return { f0: null, clarity: best };
  }
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

/** Summarise voiced frames into one sample. */
export function summarize(frames: FrameFeatures[]): VoiceSample | null {
  if (!frames.length) return null;
  const mfcc = Array.from({ length: N_MFCC }, (_, k) => frames.reduce((a, f) => a + f.mfcc[k], 0) / frames.length);
  const pitches = frames.map((f) => f.f0).filter((x): x is number => x !== null);
  return { mfcc, logF0: pitches.length ? Math.log(median(pitches)) : null, frames: frames.length };
}

/** Owner profile from enrolment chunks (each chunk ~1 s of voiced speech). */
export function buildProfile(chunks: VoiceSample[]): VoiceProfile | null {
  const usable = chunks.filter((c) => c.logF0 !== null);
  if (usable.length < 4) return null;
  const mean = Array.from({ length: N_MFCC }, (_, k) => usable.reduce((a, c) => a + c.mfcc[k], 0) / usable.length);
  const rawStd = mean.map((m, k) => Math.sqrt(usable.reduce((a, c) => a + (c.mfcc[k] - m) ** 2, 0) / usable.length));
  // Floor each spread so a very steady recording doesn't make every new sentence look foreign.
  const floor = 0.35 * (rawStd.reduce((a, b) => a + b, 0) / rawStd.length) + 1e-3;
  const pitches = usable.map((c) => c.logF0 as number);
  const logF0 = pitches.reduce((a, b) => a + b, 0) / pitches.length;
  const pitchStd = Math.sqrt(pitches.reduce((a, p) => a + (p - logF0) ** 2, 0) / pitches.length);
  return {
    version: 1,
    mean,
    std: rawStd.map((s) => Math.max(s, floor)),
    logF0,
    // At least ~8% pitch spread: people's pitch moves with mood and the road.
    logF0Std: Math.max(pitchStd, 0.08),
    samples: usable.length,
    chunkFrames: CHUNK_FRAMES,
    createdAt: new Date().toISOString(),
  };
}

/** Pitch is the most reliable cue between two people, so it counts as this many MFCC dimensions. */
const PITCH_WEIGHT = 4;

/** How far a sample is from a voice, in units of the owner's spread (≈1 means "typical"). */
export function distance(center: { mean: number[]; logF0: number }, profile: VoiceProfile, s: VoiceSample): number {
  // A sentence averages more frames than an enrolment chunk, so its expected spread is smaller.
  const shrink = Math.min(1, Math.max(0.6, Math.sqrt((profile.chunkFrames ?? CHUNK_FRAMES) / s.frames)));
  let sum = 0;
  let dims = 0;
  for (let k = 0; k < N_MFCC; k += 1) {
    sum += ((s.mfcc[k] - center.mean[k]) / (profile.std[k] * shrink)) ** 2;
    dims += 1;
  }
  if (s.logF0 !== null) {
    sum += PITCH_WEIGHT * ((s.logF0 - center.logF0) / profile.logF0Std) ** 2;
    dims += PITCH_WEIGHT;
  }
  return Math.sqrt(sum / dims);
}

/** Running average of the driver's samples during one ride. */
export interface OtherVoice {
  mean: number[];
  logF0: number;
  n: number;
}

export function addOther(other: OtherVoice | null, s: VoiceSample): OtherVoice | null {
  if (s.logF0 === null) return other;
  if (!other) return { mean: [...s.mfcc], logF0: s.logF0, n: 1 };
  const n = other.n + 1;
  return {
    mean: other.mean.map((m, k) => m + (s.mfcc[k] - m) / n),
    logF0: other.logF0 + (s.logF0 - other.logF0) / n,
    n,
  };
}

/** Below this the owner is accepted; above OWNER_REJECT it is someone else. */
export const OWNER_ACCEPT = 2.2;
export const OWNER_REJECT = 3.2;
/** Sentences shorter than this (voiced frames, ~0.4 s) are too short to judge. */
export const MIN_FRAMES = 10;
/** A "sentence" with fewer voiced or whispered frames than this (~0.15 s) was noise, not speech. */
export const MIN_SPEECH_FRAMES = 5;

export interface VoiceDecision {
  /** "passenger" (the phone's owner), "driver" (anyone else), or null when unsure. */
  speaker: VoiceVerdict;
  /**
   * True only for a clear-cut decision. Only confident decisions may overrule the
   * turn order: a wrong override would throw away a good sentence, so near-ties
   * (two similar-sounding voices) leave the turn order and the You | Driver switch in charge.
   */
  confident: boolean;
}

const UNSURE: VoiceDecision = { speaker: null, confident: false };

export function classify(profile: VoiceProfile, other: OtherVoice | null, s: VoiceSample | null): VoiceDecision {
  if (!s || s.frames < MIN_FRAMES) return UNSURE;
  const toOwner = distance(profile, profile, s);
  if (other && other.n >= 1) {
    // Both voices are known: the nearer one decides; a near-tie is "unsure".
    const toOther = distance(other, profile, s);
    const ratio = Math.min(toOwner, toOther) / Math.max(toOwner, toOther, 1e-6);
    if (toOwner < toOther * 0.85 && toOwner < OWNER_REJECT * 1.25) {
      // One driver sentence is a shaky reference; overrule the turn for the owner
      // only once the driver has been heard at least twice, and by a clear margin.
      return { speaker: "passenger", confident: other.n >= 2 && ratio < 0.45 && toOwner <= OWNER_ACCEPT };
    }
    if (toOther < toOwner * 0.85) return { speaker: "driver", confident: ratio < 0.45 || toOwner >= OWNER_REJECT * 1.2 };
    return toOwner >= OWNER_REJECT ? { speaker: "driver", confident: toOwner >= OWNER_REJECT * 1.2 } : UNSURE;
  }
  // Only the owner's voice is known. "Far from the owner" is strong evidence of someone
  // else; "close to the owner" is not (a similar voice is also close), so it is never
  // confident until the driver's voice has been heard too.
  if (toOwner <= OWNER_ACCEPT) return { speaker: "passenger", confident: false };
  if (toOwner >= OWNER_REJECT) return { speaker: "driver", confident: toOwner >= OWNER_REJECT * 1.2 };
  return UNSURE;
}
