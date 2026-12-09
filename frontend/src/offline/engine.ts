/**
 * Greedy decoding with the two ONNX Runtime graphs written by
 * tools/offline-mt/export_indictrans2.py: the encoder returns every decoder layer's
 * cross-attention keys and values; the decoder runs one step with a self-attention cache.
 * The same loop as OnnxTranslator in that script, which checks it against PyTorch.
 *
 * Takes the onnxruntime module as a parameter so it runs in the browser worker
 * (onnxruntime-web) and in tests (Node).
 */
import type { InferenceSession, Tensor } from "onnxruntime-web";

type Ort = typeof import("onnxruntime-web");

export interface EngineConfig {
  decoderLayers: number;
  heads: number;
  headDim: number;
  eosId: number;
  decoderStartId: number;
}

/** Longest output for an input of `srcLen` tokens. Keep in step with the export script. */
export const maxNewTokens = (srcLen: number) => Math.min(250, Math.floor(srcLen * 2.5) + 10);

export class Seq2SeqEngine {
  private constructor(
    private ort: Ort,
    private encoder: InferenceSession,
    private decoder: InferenceSession,
    private cfg: EngineConfig,
  ) {}

  static async create(
    ort: Ort,
    encoder: Uint8Array,
    decoder: Uint8Array,
    cfg: EngineConfig,
    options: InferenceSession.SessionOptions = {},
  ): Promise<Seq2SeqEngine> {
    const opts: InferenceSession.SessionOptions = { executionProviders: ["wasm"], graphOptimizationLevel: "all", ...options };
    const enc = await ort.InferenceSession.create(encoder, opts);
    const dec = await ort.InferenceSession.create(decoder, opts);
    return new Seq2SeqEngine(ort, enc, dec, cfg);
  }

  /** Output ids, without the start token or </s>. */
  async generate(inputIds: number[], maxNew = maxNewTokens(inputIds.length), signal?: AbortSignal): Promise<number[]> {
    const { ort, cfg } = this;
    const n = inputIds.length;
    const ids = new ort.Tensor("int64", BigInt64Array.from(inputIds, BigInt), [1, n]);
    const mask = new ort.Tensor("int64", new BigInt64Array(n).fill(1n), [1, n]);
    const cross = await this.encoder.run({ input_ids: ids, attention_mask: mask });

    let past: Record<string, Tensor> = {};
    for (let i = 0; i < cfg.decoderLayers; i++) {
      for (const kind of ["key", "value"]) {
        past[`past_${kind}_${i}`] = new ort.Tensor("float32", new Float32Array(0), [1, cfg.heads, 0, cfg.headDim]);
      }
    }
    const out: number[] = [];
    let token = cfg.decoderStartId;
    for (let step = 0; step < maxNew; step++) {
      if (signal?.aborted) throw new DOMException("Translation cancelled", "AbortError");
      const res = await this.decoder.run({
        input_ids: new ort.Tensor("int64", BigInt64Array.of(BigInt(token)), [1, 1]),
        encoder_attention_mask: mask,
        ...past,
        ...cross,
      });
      token = argmax(res.logits.data as Float32Array);
      if (token === cfg.eosId) break;
      out.push(token);
      const next: Record<string, Tensor> = {};
      for (let i = 0; i < cfg.decoderLayers; i++) {
        next[`past_key_${i}`] = res[`present_key_${i}`];
        next[`past_value_${i}`] = res[`present_value_${i}`];
      }
      past = next;
    }
    return out;
  }

  async release(): Promise<void> {
    await Promise.all([this.encoder.release(), this.decoder.release()]);
  }
}

function argmax(values: Float32Array): number {
  let best = 0;
  for (let i = 1; i < values.length; i++) if (values[i] > values[best]) best = i;
  return best;
}
