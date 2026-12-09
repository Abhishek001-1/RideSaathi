/**
 * Offline speech-to-text: the pure parts (no ONNX, no DOM), shared by the worker and tests.
 * featurize() and ctcDecode() mirror tools/offline-stt/prepare_model.py, which checks them
 * against the model's own preprocessor before a model is published.
 */
import type { LangCode } from "../../api/types";

export interface FeatureConfig {
  sample_rate: number;
  n_fft: number;
  hop: number;
  n_mels: number;
  preemph: number;
  pad_mode: "constant" | "reflect";
  mag_power: number;
  log_guard: number;
  std_eps: number;
  pad_to: number;
  /** Lower bound on each feature's variance before the square root (0 = none). */
  var_floor?: number;
  window: number[];
  /** n_mels × (n_fft / 2 + 1), row-major. */
  mel_fb: number[];
}

export interface LangVocab {
  /** Positions of this language's tokens in the decoder output; the last one is the CTC blank. */
  indices: number[];
  tokens: string[];
}

export interface ModelFile {
  path: string;
  bytes: number;
  sha256: string;
}

export interface SttManifest {
  id: string;
  version: string;
  files: { encoder: ModelFile; decoder: ModelFile; english?: ModelFile };
  io: {
    encoder: { features: string; length: string; length_type: "int32" | "int64"; output: string; output_length: string | null };
    decoder: { input: string; output: string; time_major: boolean };
  };
  features: FeatureConfig;
  languages: Record<string, LangVocab>;
  /**
   * English, from a second model (Parakeet TDT-CTC 110M, added by tools/offline-stt/add_english.py):
   * one ONNX file from features to log-probabilities, same features apart from the STFT padding.
   */
  english?: {
    io: { features: string; length: string; length_type: "int32" | "int64"; output: string; time_major: boolean };
    pad_mode: FeatureConfig["pad_mode"];
    vocab: LangVocab;
  };
}

/** Languages offline speech can recognise: IndicConformer's 22, and English from its own model. */
export const MODEL_LANGS: readonly LangCode[] = [
  "as", "bn", "brx", "doi", "gu", "hi", "kn", "kok", "ks", "mai", "ml",
  "mni", "mr", "ne", "or", "pa", "sa", "sat", "sd", "ta", "te", "ur", "en",
];

/**
 * The model language used for one of ours: itself, or a regional language's official fallback
 * (Chhattisgarhi → Hindi). Null when the model can't hear it ("not listed"). Whether the installed
 * model has it (English came later) is installedLangs()' answer.
 */
export function modelLang(code: LangCode, fallback?: LangCode): LangCode | null {
  if (MODEL_LANGS.includes(code)) return code;
  if (fallback && MODEL_LANGS.includes(fallback)) return fallback;
  return null;
}

// --- Audio ---------------------------------------------------------------------------------------

/** 16-bit PCM WAV → mono float samples at `rate` Hz. */
export function decodeWav(buf: ArrayBuffer, rate: number): Float32Array {
  const v = new DataView(buf);
  const tag = (o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") throw new Error("Not a WAV file");
  let channels = 1;
  let srcRate = rate;
  let bits = 16;
  for (let o = 12; o + 8 <= v.byteLength; ) {
    const id = tag(o);
    const size = v.getUint32(o + 4, true);
    if (id === "fmt ") {
      channels = v.getUint16(o + 10, true);
      srcRate = v.getUint32(o + 12, true);
      bits = v.getUint16(o + 22, true);
    } else if (id === "data") {
      if (bits !== 16) throw new Error("Only 16-bit WAV is supported");
      const frames = Math.floor(Math.min(size, v.byteLength - o - 8) / (2 * channels));
      const mono = new Float32Array(frames);
      for (let i = 0; i < frames; i += 1) {
        let s = 0;
        for (let c = 0; c < channels; c += 1) s += v.getInt16(o + 8 + (i * channels + c) * 2, true);
        mono[i] = s / channels / 32768;
      }
      return resample(mono, srcRate, rate);
    }
    o += 8 + size + (size % 2);
  }
  throw new Error("WAV has no audio data");
}

function resample(x: Float32Array, from: number, to: number): Float32Array {
  if (from === to || x.length < 2) return x;
  const n = Math.floor((x.length * to) / from);
  const out = new Float32Array(n);
  const step = (x.length - 1) / Math.max(n - 1, 1);
  for (let i = 0; i < n; i += 1) {
    const p = i * step;
    const j = Math.floor(p);
    out[i] = x[j] + (x[Math.min(j + 1, x.length - 1)] - x[j]) * (p - j);
  }
  return out;
}

// --- Log-mel features ----------------------------------------------------------------------------

function fftTables(n: number) {
  if (n & (n - 1)) throw new Error(`n_fft ${n} is not a power of two`);
  const rev = new Uint32Array(n);
  const bits = Math.log2(n);
  for (let i = 0; i < n; i += 1) {
    let r = 0;
    for (let b = 0; b < bits; b += 1) r |= ((i >> b) & 1) << (bits - 1 - b);
    rev[i] = r;
  }
  const cos = new Float64Array(n / 2);
  const sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i += 1) {
    cos[i] = Math.cos((-2 * Math.PI * i) / n);
    sin[i] = Math.sin((-2 * Math.PI * i) / n);
  }
  return { rev, cos, sin };
}

/** In-place radix-2 FFT. */
function fft(re: Float64Array, im: Float64Array, t: ReturnType<typeof fftTables>) {
  const n = re.length;
  for (let i = 0; i < n; i += 1) {
    const j = t.rev[i];
    if (j > i) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    const step = n / size;
    for (let s = 0; s < n; s += size) {
      for (let k = 0; k < half; k += 1) {
        const wr = t.cos[k * step];
        const wi = t.sin[k * step];
        const a = s + k;
        const b = a + half;
        const xr = re[b] * wr - im[b] * wi;
        const xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
      }
    }
  }
}

export interface Features {
  /** [1, n_mels, frames], feature-major. */
  data: Float32Array;
  frames: number;
  /** Frames that hold audio (the rest is padding). */
  valid: number;
}

/** NeMo's log-mel preprocessor in inference mode (pre-emphasis, centred STFT, per-feature normalisation). */
export function featurize(pcm: Float32Array, f: FeatureConfig): Features {
  const { n_fft: nfft, hop, n_mels: nm } = f;
  const pad = nfft / 2;
  const n = pcm.length;
  const x = new Float64Array(n + 2 * pad);
  for (let i = 0; i < n; i += 1) x[pad + i] = f.preemph && i > 0 ? pcm[i] - f.preemph * pcm[i - 1] : pcm[i];
  if (f.pad_mode === "reflect") {
    for (let i = 1; i <= pad; i += 1) {
      x[pad - i] = x[pad + Math.min(i, n - 1)];
      x[pad + n - 1 + i] = x[pad + n - 1 - Math.min(i, n - 1)];
    }
  }
  const win = new Float64Array(nfft);
  const off = Math.floor((nfft - f.window.length) / 2);
  f.window.forEach((w, i) => (win[off + i] = w));

  const bins = nfft / 2 + 1;
  const valid = Math.floor(n / hop) + 1;
  const frames = f.pad_to > 0 ? Math.ceil(valid / f.pad_to) * f.pad_to : valid;
  const mel = new Float64Array(valid * nm); // [T, n_mels]
  const t = fftTables(nfft);
  const re = new Float64Array(nfft);
  const im = new Float64Array(nfft);
  const power = new Float64Array(bins);
  for (let fr = 0; fr < valid; fr += 1) {
    for (let i = 0; i < nfft; i += 1) {
      re[i] = x[fr * hop + i] * win[i];
      im[i] = 0;
    }
    fft(re, im, t);
    for (let k = 0; k < bins; k += 1) power[k] = Math.pow(Math.hypot(re[k], im[k]), f.mag_power);
    for (let m = 0; m < nm; m += 1) {
      let s = 0;
      const row = m * bins;
      for (let k = 0; k < bins; k += 1) s += f.mel_fb[row + k] * power[k];
      mel[fr * nm + m] = Math.log(s + f.log_guard);
    }
  }

  const data = new Float32Array(nm * frames);
  for (let m = 0; m < nm; m += 1) {
    let mean = 0;
    for (let fr = 0; fr < valid; fr += 1) mean += mel[fr * nm + m];
    mean /= valid;
    let v = 0;
    for (let fr = 0; fr < valid; fr += 1) v += (mel[fr * nm + m] - mean) ** 2;
    const std = Math.sqrt(Math.max(v / Math.max(valid - 1, 1), f.var_floor ?? 0)) + f.std_eps;
    for (let fr = 0; fr < valid; fr += 1) data[m * frames + fr] = (mel[fr * nm + m] - mean) / std;
  }
  return { data, frames, valid };
}

// --- CTC decoding --------------------------------------------------------------------------------

export interface Transcript {
  text: string;
  /** Mean probability of the emitted tokens, 0–1 (0 when nothing was heard). */
  confidence: number;
}

/** Greedy CTC over one language's slice of the output. `dims` is the decoder output shape. */
export function ctcDecode(logits: Float32Array, dims: readonly number[], timeMajor: boolean, valid: number, lang: LangVocab): Transcript {
  const [, d1, d2] = dims;
  const steps = Math.min(valid, timeMajor ? d1 : d2);
  const at = timeMajor ? (t: number, v: number) => logits[t * d2 + v] : (t: number, v: number) => logits[v * d2 + t];
  const k = lang.indices.length;
  const blank = k - 1;
  const row = new Float64Array(k);
  let text = "";
  let probSum = 0;
  let emitted = 0;
  let prev = -1;
  for (let t = 0; t < steps; t += 1) {
    let max = -Infinity;
    let best = 0;
    for (let j = 0; j < k; j += 1) {
      row[j] = at(t, lang.indices[j]);
      if (row[j] > max) {
        max = row[j];
        best = j;
      }
    }
    if (best !== prev && best !== blank) {
      let z = 0;
      for (let j = 0; j < k; j += 1) z += Math.exp(row[j] - max);
      text += lang.tokens[best];
      probSum += 1 / z;
      emitted += 1;
    }
    prev = best;
  }
  return {
    text: text.replace(/▁/g, " ").replace(/\s+/g, " ").trim(),
    confidence: emitted ? probSum / emitted : 0,
  };
}
