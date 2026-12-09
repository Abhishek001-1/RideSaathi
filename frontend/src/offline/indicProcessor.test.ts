import { describe, expect, it } from "vitest";
import fixture from "./__fixtures__/indic-processor.json";
import { postprocess, preprocess } from "./indicProcessor";

// Vectors from tools/offline-mt/gen_test_vectors.py (the Python reference). Every one
// must match exactly: the model only sees what this pipeline produces.

describe("IndicProcessor port matches the Python reference", () => {
  it.each(fixture.preprocess.map((v) => [v.src, v.input, v] as const))("preprocess %s: %s", (_lang, _input, v) => {
    expect(preprocess(v.input, v.src, v.tgt).text).toBe(v.output);
  });

  it.each(fixture.postprocess.map((v) => [v.lang, v.source, v] as const))("postprocess %s: %s", (_lang, _source, v) => {
    const target = preprocess(v.source, v.lang, "", true);
    expect(target.text).toBe(v.input);
    expect(postprocess(v.input, v.lang, target.entities)).toBe(v.output);
  });
});

describe("numbers survive the pipeline", () => {
  it("keeps times and fares intact", () => {
    const p = preprocess("भैया, 9:30 बजे ₹250 दूंगा", "hin_Deva", "kan_Knda");
    expect(p.text).toContain("9:30");
    expect(p.text).toContain("250");
  });
});
