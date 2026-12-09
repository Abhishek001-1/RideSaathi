/**
 * Timing of the offline pipeline (not a pass/fail test): RS_BENCH=1 RS_STT_CLIPS=<dir> npx vitest run src/offline/bench.test.ts
 * Prints load time and per-sentence time for speech and translation, with 1 and 4 threads.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as ort from "onnxruntime-web";
import { describe, it } from "vitest";
import { Seq2SeqEngine } from "./engine";
import type { SttManifest } from "./stt/core";
import { createEngine } from "./stt/engine";
import { IndicTransTokenizer } from "./tokenizer";
import { translateWith } from "./translator";

const MODELS = fileURLToPath(new URL("../../public/models/", import.meta.url));
const CLIPS = process.env.RS_STT_CLIPS ?? "";
const run = process.env.RS_BENCH === "1" && existsSync(join(MODELS, "indic-conformer", "manifest.json"));
const ms = (t: number) => `${Math.round(performance.now() - t)} ms`;

describe.skipIf(!run)("offline timing", () => {
  it("measures", { timeout: 1_800_000 }, async () => {
    const threads = Number(process.env.RS_THREADS ?? "1");
    ort.env.wasm.numThreads = threads;
    console.log(`threads: ${threads}`);

    // Speech
    let t = performance.now();
    const dir = join(MODELS, "indic-conformer");
    const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf-8")) as SttManifest;
    const file = (p: string) => new Uint8Array(readFileSync(join(dir, p)));
    const stt = await createEngine(ort, manifest, file(manifest.files.encoder.path), file(manifest.files.decoder.path), async () =>
      file(manifest.files.english!.path),
    );
    console.log(`speech load: ${ms(t)}`);
    for (const wav of readdirSync(CLIPS).filter((f) => f.endsWith(".wav"))) {
      const buf = readFileSync(join(CLIPS, wav));
      const seconds = (buf.byteLength - 44) / 2 / 16000; // rough, for the ratio
      t = performance.now();
      const r = await stt.transcribe(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), wav.match(/^[a-z]+/)![0]);
      console.log(`speech ${wav} (~${seconds.toFixed(1)} s audio): ${ms(t)}  "${r.text}"`);
    }

    // Translation
    for (const [folder, src, tgt, text] of [
      ["indictrans2-indic-indic-320M-int8", "hin_Deva", "kan_Knda", "कृपया बस स्टैंड के पास रोकिए, मैं 250 रुपये दूँगा।"],
      ["indictrans2-en-indic-200M-int8", "eng_Latn", "hin_Deva", "Please stop near the bus stand, I will pay 250 rupees."],
      ["indictrans2-indic-en-200M-int8", "hin_Deva", "eng_Latn", "कृपया बस स्टैंड के पास रोकिए, मैं 250 रुपये दूँगा।"],
    ] as const) {
      const d = join(MODELS, folder);
      const json = <T,>(name: string): T => JSON.parse(readFileSync(join(d, name), "utf-8")) as T;
      t = performance.now();
      const config = json<{ config: never }>("manifest.json").config;
      const tokenizer = new IndicTransTokenizer(json("src_spm.json"), json("src_vocab.json"), json("tgt_vocab.json"), config);
      const engine = await Seq2SeqEngine.create(ort, new Uint8Array(readFileSync(join(d, "encoder.ort"))), new Uint8Array(readFileSync(join(d, "decoder.ort"))), config);
      console.log(`${folder} load: ${ms(t)}`);
      for (let i = 0; i < 2; i += 1) {
        t = performance.now();
        const out = await translateWith({ tokenizer, engine }, text, src, tgt);
        console.log(`  translate ${src}→${tgt} #${i + 1}: ${ms(t)}  "${out}"`);
      }
      await engine.release();
    }
  });
});
