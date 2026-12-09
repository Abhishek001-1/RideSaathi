/**
 * IndicConformer (and the English model, when the manifest has one) on ONNX Runtime: WAV in, text
 * out. Takes the runtime as an argument so the same code runs in the browser worker and in Node tests.
 */
import type * as Ort from "onnxruntime-web";
import { ctcDecode, decodeWav, featurize, type SttManifest, type Transcript } from "./core";

export interface Engine {
  transcribe(wav: ArrayBuffer, lang: string): Promise<Transcript>;
  /** Load what `lang` needs now (English has its own model), so its first sentence isn't slow. */
  prepare(lang: string): Promise<void>;
}

/**
 * `loadEnglish` reads the English model's bytes. It is called only when English is first heard,
 * so rides in Indian languages don't hold its ~130 MB in memory.
 */
export async function createEngine(
  ort: typeof Ort,
  manifest: SttManifest,
  encoderBytes: Uint8Array,
  decoderBytes: Uint8Array,
  loadEnglish?: () => Promise<Uint8Array>,
): Promise<Engine> {
  const opts: Ort.InferenceSession.SessionOptions = { executionProviders: ["wasm"], graphOptimizationLevel: "all" };
  const decoder = await ort.InferenceSession.create(decoderBytes, opts);
  const encoder = await ort.InferenceSession.create(encoderBytes, opts);
  const { io, features: fc } = manifest;
  let english: Promise<Ort.InferenceSession> | null = null;

  function englishSession(): Promise<Ort.InferenceSession> {
    if (!loadEnglish) return Promise.reject(new Error("Offline speech doesn't support en"));
    english ??= loadEnglish()
      .then((bytes) => ort.InferenceSession.create(bytes, opts))
      .catch((err) => {
        english = null;
        throw err;
      });
    return english;
  }

  async function transcribeEnglish(wav: ArrayBuffer): Promise<Transcript> {
    const en = manifest.english!;
    const session = await englishSession();
    const f = featurize(decodeWav(wav, fc.sample_rate), { ...fc, pad_mode: en.pad_mode });
    const length =
      en.io.length_type === "int64"
        ? new ort.Tensor("int64", BigInt64Array.from([BigInt(f.valid)]), [1])
        : new ort.Tensor("int32", Int32Array.from([f.valid]), [1]);
    const out = await session.run({ [en.io.features]: new ort.Tensor("float32", f.data, [1, fc.n_mels, f.frames]), [en.io.length]: length });
    const logits = out[en.io.output];
    try {
      const steps = en.io.time_major ? logits.dims[1] : logits.dims[2];
      return ctcDecode(logits.data as Float32Array, logits.dims, en.io.time_major, steps, en.vocab);
    } finally {
      for (const t of Object.values(out)) t.dispose();
    }
  }

  return {
    async prepare(lang) {
      if (lang === "en" && manifest.english) await englishSession();
    },
    async transcribe(wav, lang) {
      if (lang === "en" && manifest.english) return transcribeEnglish(wav);
      const vocab = manifest.languages[lang];
      if (!vocab) throw new Error(`Offline speech doesn't support ${lang}`);
      const f = featurize(decodeWav(wav, fc.sample_rate), fc);
      const e = io.encoder;
      const length =
        e.length_type === "int64"
          ? new ort.Tensor("int64", BigInt64Array.from([BigInt(f.valid)]), [1])
          : new ort.Tensor("int32", Int32Array.from([f.valid]), [1]);
      const enc = await encoder.run({ [e.features]: new ort.Tensor("float32", f.data, [1, fc.n_mels, f.frames]), [e.length]: length });
      const encoded = enc[e.output];
      const encValid = e.output_length ? Number(enc[e.output_length].data[0]) : encoded.dims[2];
      const dec = await decoder.run({ [io.decoder.input]: encoded });
      const logits = dec[io.decoder.output];
      try {
        return ctcDecode(logits.data as Float32Array, logits.dims, io.decoder.time_major, encValid, vocab);
      } finally {
        for (const t of [...Object.values(enc), ...Object.values(dec)]) t.dispose();
      }
    },
  };
}
