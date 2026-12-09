/**
 * The offline demo languages (English, Hindi, Kannada, Tamil): every direction between them
 * translated by the real models through the app's own route and code. Skipped until all three
 * model folders exist (tools/offline-mt).
 */
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as ort from "onnxruntime-web";
import { describe, expect, it } from "vitest";
import type { LangCode } from "../api/types";
import type { ModelId } from "./constants";
import { Seq2SeqEngine } from "./engine";
import { offlineRoute } from "./languages";
import { IndicTransTokenizer } from "./tokenizer";
import { translateWith } from "./translator";

// As in constants.ts (which reads the page's location, so it can't be imported here).
const MODEL_FOLDERS: Record<ModelId, string> = {
  "indic-indic": "indictrans2-indic-indic-320M-int8",
  "en-indic": "indictrans2-en-indic-200M-int8",
  "indic-en": "indictrans2-indic-en-200M-int8",
};
const dir = (id: ModelId) => fileURLToPath(new URL(`../../public/models/${MODEL_FOLDERS[id]}/`, import.meta.url));
const IDS: ModelId[] = ["indic-indic", "en-indic", "indic-en"];
const have = IDS.every((id) => existsSync(`${dir(id)}manifest.json`));

const SAID: Record<string, string> = {
  en: "Please stop near the bus stand, I will pay 250 rupees.",
  hi: "कृपया बस स्टैंड के पास रोकिए, मैं 250 रुपये दूँगा।",
  kn: "ದಯವಿಟ್ಟು ಬಸ್ ನಿಲ್ದಾಣದ ಹತ್ತಿರ ನಿಲ್ಲಿಸಿ, ನಾನು 250 ರೂಪಾಯಿ ಕೊಡುತ್ತೇನೆ.",
  ta: "தயவுசெய்து பேருந்து நிலையம் அருகே நிறுத்துங்கள், நான் 250 ரூபாய் தருகிறேன்.",
};
/** The script each language must come out in. */
const SCRIPT: Record<string, RegExp> = { en: /[A-Za-z]/, hi: /[ऀ-ॿ]/, kn: /[ಀ-೿]/, ta: /[஀-௿]/ };
const LANGS = Object.keys(SAID) as LangCode[];

describe.skipIf(!have)("offline demo languages: English, Hindi, Kannada, Tamil", () => {
  it("translates every direction, keeping the number", { timeout: 900_000 }, async () => {
    ort.env.wasm.numThreads = 1;
    const models = new Map<ModelId, { tokenizer: IndicTransTokenizer; engine: Seq2SeqEngine }>();
    const load = async (id: ModelId) => {
      if (!models.has(id)) {
        const json = <T,>(name: string): T => JSON.parse(readFileSync(dir(id) + name, "utf-8")) as T;
        const config = json<{ config: never }>("manifest.json").config;
        const tokenizer = new IndicTransTokenizer(json("src_spm.json"), json("src_vocab.json"), json("tgt_vocab.json"), config);
        const engine = await Seq2SeqEngine.create(
          ort,
          new Uint8Array(readFileSync(`${dir(id)}encoder.ort`)),
          new Uint8Array(readFileSync(`${dir(id)}decoder.ort`)),
          config,
        );
        models.set(id, { tokenizer, engine });
      }
      return models.get(id)!;
    };
    try {
      for (const src of LANGS) {
        for (const tgt of LANGS) {
          if (src === tgt) continue;
          const steps = offlineRoute(src, tgt, new Set(IDS))!;
          expect(steps, `${src}→${tgt}`).toHaveLength(1); // one model, directly
          let text = SAID[src];
          for (const s of steps) text = await translateWith(await load(s.model), text, s.src, s.tgt);
          console.log(`${src}→${tgt} [${steps[0].model}]: ${text}`);
          expect(text, `${src}→${tgt}`).toMatch(SCRIPT[tgt]);
          expect(text, `${src}→${tgt}: the fare`).toMatch(/250|२५०|೨೫೦|௨௫௦/);
        }
      }
    } finally {
      for (const m of models.values()) await m.engine.release();
    }
  });
});
