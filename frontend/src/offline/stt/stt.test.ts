/**
 * Runs the browser's offline speech code (features, engine, onnxruntime-web) on real clips.
 * Needs the built model (tools/offline-stt) and a folder of clips: RS_STT_CLIPS=<dir> holding
 * <lang><n>.wav with the words in <lang><n>.txt (e.g. hi1.wav + hi1.txt, en1.wav + en1.txt).
 * Skipped when either is missing.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as ort from "onnxruntime-web";
import { describe, expect, it } from "vitest";
import type { SttManifest } from "./core";
import { createEngine } from "./engine";

const MODEL = fileURLToPath(new URL("../../../public/models/indic-conformer/", import.meta.url));
const CLIPS = process.env.RS_STT_CLIPS ?? "";
const ready = existsSync(join(MODEL, "manifest.json")) && CLIPS !== "" && existsSync(CLIPS);

/** Character error rate after lower-casing and dropping punctuation. */
function cer(heard: string, said: string): number {
  const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}' ]/gu, "").replace(/\s+/g, " ").trim();
  const a = [...norm(heard)];
  const b = [...norm(said)];
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cur = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return d[b.length] / Math.max(a.length, b.length, 1);
}

describe.skipIf(!ready)("offline speech on real clips", () => {
  it("writes down every clip closely", { timeout: 600_000 }, async () => {
    ort.env.wasm.numThreads = 1;
    const manifest = JSON.parse(readFileSync(join(MODEL, "manifest.json"), "utf-8")) as SttManifest;
    const file = (p: string) => new Uint8Array(readFileSync(join(MODEL, p)));
    const english = manifest.files.english;
    const engine = await createEngine(
      ort,
      manifest,
      file(manifest.files.encoder.path),
      file(manifest.files.decoder.path),
      english ? async () => file(english.path) : undefined,
    );
    const wavs = readdirSync(CLIPS).filter((f) => /^[a-z]+\d*\.wav$/.test(f));
    expect(wavs.length).toBeGreaterThan(0);
    for (const wav of wavs) {
      const lang = wav.match(/^[a-z]+/)![0];
      const said = readFileSync(join(CLIPS, wav.replace(/\.wav$/, ".txt")), "utf-8").trim();
      const buf = readFileSync(join(CLIPS, wav));
      const r = await engine.transcribe(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), lang);
      const err = cer(r.text, said);
      console.log(`${wav} [${lang}] CER ${err.toFixed(3)} conf ${r.confidence.toFixed(2)}: ${r.text}`);
      expect(err, `${wav}: heard "${r.text}", said "${said}"`).toBeLessThan(0.2);
    }
  });
});
