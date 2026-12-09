/**
 * IndicTrans2's tokenizer (IndicTransTokenizer): the two language tags stay whole, the
 * sentence goes through the source SentencePiece model, pieces map to ids through the
 * model's own dictionary (dict.SRC.json, not SentencePiece ids), and </s> ends the input.
 * Decoding maps ids through dict.TGT.json and behaves like batch_decode(...,
 * skip_special_tokens=True, clean_up_tokenization_spaces=True).
 */
import { pyStrip } from "./indicProcessor";
import { SentencePiece, type SpmModelJson } from "./sentencepiece";

export interface TokenizerConfig {
  bosId: number;
  padId: number;
  eosId: number;
  unkId: number;
  maxSourceTokens: number;
}

/** transformers' clean_up_tokenization. */
export function cleanUpTokenization(text: string): string {
  return [
    [" .", "."], [" ?", "?"], [" !", "!"], [" ,", ","], [" ' ", "'"],
    [" n't", "n't"], [" 'm", "'m"], [" 's", "'s"], [" 've", "'ve"], [" 're", "'re"],
  ].reduce((t, [a, b]) => t.split(a).join(b), text);
}

export class IndicTransTokenizer {
  private spm: SentencePiece;
  private tgtPieces = new Map<number, string>();
  private special: Set<number>;

  constructor(
    spmModel: SpmModelJson,
    private srcVocab: Record<string, number>,
    tgtVocab: Record<string, number>,
    private cfg: TokenizerConfig,
  ) {
    this.spm = new SentencePiece(spmModel);
    for (const [piece, id] of Object.entries(tgtVocab)) this.tgtPieces.set(id, piece);
    this.special = new Set([cfg.bosId, cfg.padId, cfg.eosId, cfg.unkId]);
  }

  /** "src_lang tgt_lang sentence" (from preprocess) -> input ids. */
  encode(prepared: string): number[] {
    // Python: text.split(" ", 2)
    const first = prepared.indexOf(" ");
    const second = prepared.indexOf(" ", first + 1);
    const src = prepared.slice(0, first);
    const tgt = prepared.slice(first + 1, second === -1 ? undefined : second);
    const sentence = second === -1 ? "" : prepared.slice(second + 1);
    const tokens = [src, tgt, ...this.spm.encode(sentence).map((p) => p.piece)];
    const ids = tokens.map((t) => this.srcVocab[t] ?? this.cfg.unkId);
    // Truncation keeps room for </s>, like tokenizer(..., truncation=True).
    return [...ids.slice(0, this.cfg.maxSourceTokens - 1), this.cfg.eosId];
  }

  decode(ids: number[]): string {
    const text = ids
      .filter((id) => !this.special.has(id))
      .map((id) => this.tgtPieces.get(id) ?? "")
      .join("")
      .split("▁")
      .join(" ");
    return cleanUpTokenization(pyStrip(text));
  }
}
