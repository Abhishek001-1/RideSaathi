import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as ort from "onnxruntime-web";
import { describe, expect, it } from "vitest";
import expected from "./__fixtures__/tiny-model/expected.json";
import { Seq2SeqEngine } from "./engine";

// A tiny random model exported, quantized and converted exactly like the real one by
// tools/offline-mt/export_indictrans2.py --self-test, with the tokens Python ONNX Runtime
// produced for it. The browser loop must produce the same tokens.

const file = (name: string) =>
  new Uint8Array(readFileSync(fileURLToPath(new URL(`./__fixtures__/tiny-model/${name}`, import.meta.url))));

ort.env.wasm.numThreads = 1;

describe("Seq2SeqEngine on the tiny int8 model", () => {
  it("matches Python ONNX Runtime greedy decoding", async () => {
    const engine = await Seq2SeqEngine.create(ort, file("encoder.ort"), file("decoder.ort"), expected.config);
    try {
      for (const c of expected.cases) {
        expect(await engine.generate(c.input_ids)).toEqual(c.output_ids);
      }
    } finally {
      await engine.release();
    }
  }, 60_000);

  it("stops when aborted", async () => {
    const engine = await Seq2SeqEngine.create(ort, file("encoder.ort"), file("decoder.ort"), expected.config);
    const ctrl = new AbortController();
    ctrl.abort();
    await expect(engine.generate(expected.cases[0].input_ids, undefined, ctrl.signal)).rejects.toThrow(/cancelled/);
    await engine.release();
  });
});
