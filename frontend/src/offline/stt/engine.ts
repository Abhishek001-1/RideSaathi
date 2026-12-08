/**
 * IndicConformer on ONNX Runtime: WAV in, text out. Takes the runtime as an argument so the same
 * code runs in the browser worker and in Node tests.
 */
import type * as Ort from "onnxruntime-web";
import { ctcDecode, decodeWav, featurize, type SttManifest, type Transcript } from "./core";

export interface Engine {
  transcribe(wav: ArrayBuffer, lang: string): Promise<Transcript>;
}

export async function createEngine(ort: typeof Ort, manifest: SttManifest, encoderBytes: Uint8Array, decoderBytes: Uint8Array): Promise<Engine> {
  const opts: Ort.InferenceSession.SessionOptions = { executionProviders: ["wasm"], graphOptimizationLevel: "all" };
  const decoder = await ort.InferenceSession.create(decoderBytes, opts);
  const encoder = await ort.InferenceSession.create(encoderBytes, opts);
  const { io, features: fc } = manifest;

  return {
    async transcribe(wav, lang) {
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
