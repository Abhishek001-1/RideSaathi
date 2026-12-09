import { describe, expect, it } from "vitest";
import fixture from "./__fixtures__/sentencepiece.json";
import { SentencePiece, type SpmModelJson } from "./sentencepiece";

// Vectors from tools/offline-mt/gen_spm_vectors.py: small models trained with the
// sentencepiece library, and the pieces its Python bindings produce.

const models = Object.fromEntries(
  Object.entries(fixture.models).map(([name, json]) => [name, new SentencePiece(json as SpmModelJson)]),
);

describe("SentencePiece port matches the C++ library", () => {
  it.each(fixture.cases.map((c) => [c.model, JSON.stringify(c.text), c] as const))("%s %s", (_m, _t, c) => {
    expect(models[c.model].encode(c.text).map((p) => p.piece)).toEqual(c.pieces);
  });
});
