import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as ort from "onnxruntime-web";
import { describe, expect, it } from "vitest";
import spmFixture from "./__fixtures__/sentencepiece.json";
import { Seq2SeqEngine } from "./engine";
import { postprocess, preprocess } from "./indicProcessor";
import type { ModelId } from "./constants";
import { floresTag, offlineLang, offlineRoute, offlineSupports } from "./languages";
import { extractNumbers, numbersPreserved } from "./numbers";
import type { SpmModelJson } from "./sentencepiece";
import { IndicTransTokenizer, cleanUpTokenization } from "./tokenizer";
import { offlineResult, translateWith } from "./translator";

describe("number guard (same rule as the backend)", () => {
  it("reads Indic digits and drops thousands separators", () => {
    expect(extractNumbers("₹१,२५० और 9:30")).toEqual(["1250", "9", "30"]);
    expect(extractNumbers("৩ নম্বর গেট")).toEqual(["3"]);
    expect(extractNumbers("௫௦ ரூபாய்")).toEqual(["50"]);
  });
  it("needs every source number in the translation", () => {
    expect(numbersPreserved("₹250 दूंगा", "₹ ೨೫೦ ಕೊಡುತ್ತೇನೆ")).toBe(true);
    expect(numbersPreserved("₹250 दूंगा", "₹205 ಕೊಡುತ್ತೇನೆ")).toBe(false);
  });
  it("flags a changed number as low confidence", () => {
    const ok = offlineResult("₹250", "hi", "kn", "₹250");
    expect([ok.confidence, ok.low_confidence, ok.notice, ok.provider]).toEqual([0.8, false, "Offline", "on-device"]);
    const bad = offlineResult("₹250", "hi", "kn", "₹25");
    expect([bad.confidence, bad.low_confidence, bad.notice]).toEqual([0.4, true, "A number may have changed. Please check."]);
  });
});

describe("languages", () => {
  it("covers English and the 22 scheduled languages", () => {
    expect(floresTag("hi")).toBe("hin_Deva");
    expect(floresTag("kok")).toBe("gom_Deva");
    expect(floresTag("en")).toBe("eng_Latn");
    expect(offlineSupports("ta", "bn")).toBe(true);
    expect(offlineSupports("hi", "en")).toBe(true);
  });
  it("uses the official fallback of a regional language", () => {
    expect(offlineLang("bho")).toBe("hi");
    expect(offlineLang("tcy")).toBe("kn");
    expect(offlineLang("kha")).toBe("en");
    expect(offlineLang("xx")).toBeNull(); // "Other": only its typed name says what it is
  });

  const all = new Set<ModelId>(["indic-indic", "en-indic", "indic-en"]);
  const englishOnly = new Set<ModelId>(["en-indic", "indic-en"]);
  it("picks the model for each direction", () => {
    expect(offlineRoute("en", "ta", all)).toEqual([{ model: "en-indic", src: "eng_Latn", tgt: "tam_Taml" }]);
    expect(offlineRoute("ta", "en", all)).toEqual([{ model: "indic-en", src: "tam_Taml", tgt: "eng_Latn" }]);
    expect(offlineRoute("ta", "hi", all)).toEqual([{ model: "indic-indic", src: "tam_Taml", tgt: "hin_Deva" }]);
    expect(offlineRoute("bho", "hi", all)).toEqual([]); // both Hindi for the model
    expect(offlineRoute("kha", "hi", all)).toEqual([{ model: "en-indic", src: "eng_Latn", tgt: "hin_Deva" }]);
  });
  it("goes through English when only the English pack is installed", () => {
    expect(offlineRoute("ta", "hi", englishOnly)).toEqual([
      { model: "indic-en", src: "tam_Taml", tgt: "eng_Latn" },
      { model: "en-indic", src: "eng_Latn", tgt: "hin_Deva" },
    ]);
    expect(offlineRoute("en", "hi", new Set<ModelId>(["indic-indic"]))).toBeNull();
    expect(offlineRoute("xx", "hi", all)).toBeNull();
  });
  it("gives a translation through English less confidence", () => {
    expect(offlineResult("ठीक है", "hi", "ta", "சரி", 2).confidence).toBe(0.7);
  });
});

describe("IndicTransTokenizer", () => {
  const spm = spmFixture.models.unigram_nfkc as SpmModelJson;
  const pieces = spm.pieces.map(([p]) => p as string);
  const vocab: Record<string, number> = { "<s>": 0, "<pad>": 1, "</s>": 2, "<unk>": 3, hin_Deva: 4, tam_Taml: 5 };
  pieces.slice(3, 200).forEach((p) => (vocab[p] ??= Object.keys(vocab).length));
  const cfg = { bosId: 0, padId: 1, eosId: 2, unkId: 3, maxSourceTokens: 8 };
  const tok = new IndicTransTokenizer(spm, vocab, vocab, cfg);

  it("keeps the language tags whole and ends with </s>", () => {
    const ids = tok.encode("hin_Deva tam_Taml a");
    expect(ids.slice(0, 2)).toEqual([4, 5]);
    expect(ids[ids.length - 1]).toBe(2);
  });
  it("maps pieces missing from the dictionary to <unk> and truncates", () => {
    const ids = tok.encode(`hin_Deva tam_Taml ${"ẞ ".repeat(20)}`);
    expect(ids).toHaveLength(cfg.maxSourceTokens);
    expect(ids).toContain(3);
  });
  it("decodes like batch_decode(skip_special_tokens, clean_up_tokenization_spaces)", () => {
    const ids = [0, vocab[pieces.find((p) => p.startsWith("▁") && p.length > 2)!], 3, 2, 1];
    expect(tok.decode(ids)).toBe(pieces.find((p) => p.startsWith("▁") && p.length > 2)!.slice(1));
    // Outputs of transformers' PreTrainedTokenizerBase.clean_up_tokenization.
    expect(cleanUpTokenization("ok , fine . do n't")).toBe("ok, fine. don't");
    expect(cleanUpTokenization("I 'm here , isn ' t it ?")).toBe("I'm here, isn't it?");
    expect(cleanUpTokenization("a ' b")).toBe("a'b");
  });
});

// --- The real models, once tools/offline-mt/export_indictrans2.py has written them -------

interface ParityRecord {
  text: string;
  src: string;
  tgt: string;
  prepared: string;
  input_ids: number[];
  output_ids: number[];
  decoded: string;
  translation: string;
}

for (const folder of ["indictrans2-indic-indic-320M-int8", "indictrans2-en-indic-200M-int8", "indictrans2-indic-en-200M-int8"]) {
  const dir = fileURLToPath(new URL(`../../public/models/${folder}/`, import.meta.url));
  const have = existsSync(`${dir}parity.json`) && existsSync(`${dir}manifest.json`);
  const json = <T,>(name: string): T => JSON.parse(readFileSync(dir + name, "utf-8")) as T;

  describe.skipIf(!have)(`${folder} matches the Python export (parity.json)`, () => {
    const records = have ? json<ParityRecord[]>("parity.json") : [];
    const config = have ? json<{ config: never }>("manifest.json").config : (null as never);
    const tok = have ? new IndicTransTokenizer(json("src_spm.json"), json("src_vocab.json"), json("tgt_vocab.json"), config) : null;

    it("preprocess, encode, decode and postprocess agree on every record", () => {
      for (const r of records) {
        const prepared = preprocess(r.text, r.src, r.tgt);
        expect(prepared.text, r.text).toBe(r.prepared);
        expect(tok!.encode(prepared.text), r.text).toEqual(r.input_ids);
        const decoded = tok!.decode(r.output_ids);
        expect(decoded, r.text).toBe(r.decoded);
        expect(postprocess(decoded, r.tgt, prepared.entities), r.text).toBe(r.translation);
      }
    });

    it("onnxruntime-web produces the same translations (first 15 records)", async () => {
      ort.env.wasm.numThreads = 1;
      const engine = await Seq2SeqEngine.create(
        ort,
        new Uint8Array(readFileSync(`${dir}encoder.ort`)),
        new Uint8Array(readFileSync(`${dir}decoder.ort`)),
        config,
      );
      try {
        for (const r of records.slice(0, 15)) {
          expect(await translateWith({ tokenizer: tok!, engine }, r.text, r.src, r.tgt), r.text).toBe(r.translation);
        }
      } finally {
        await engine.release();
      }
    }, 600_000);
  });
}
