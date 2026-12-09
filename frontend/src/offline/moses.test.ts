import { describe, expect, it } from "vitest";
import fixture from "./__fixtures__/moses.json";
import { mosesDetokenize, mosesNormalize, mosesTokenize } from "./moses";

// Vectors from tools/offline-mt/gen_moses_vectors.py: sacremoses' own output.

const cases = fixture.cases.map((c) => [JSON.stringify(c.text), c] as const);

describe(`Moses port matches sacremoses ${fixture.sacremoses}`, () => {
  it.each(cases)("normalize %s", (_t, c) => expect(mosesNormalize(c.text)).toBe(c.normalized));
  it.each(cases)("tokenize %s", (_t, c) => {
    expect(mosesTokenize(c.text)).toEqual(c.tokens);
    expect(mosesTokenize(c.normalized)).toEqual(c.tokensOfNormalized);
  });
  it.each(cases)("detokenize %s", (_t, c) => {
    expect(mosesDetokenize(c.tokensOfNormalized)).toBe(c.detokTokens);
    expect(mosesDetokenize(c.text.split(" "))).toBe(c.detokSplit);
  });
});
