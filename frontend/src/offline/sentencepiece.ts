/**
 * SentencePiece encoding (unigram and BPE), following the C++ library's algorithms:
 * normalizer.cc (precompiled charsmap in a Darts double-array trie, whitespace handling),
 * unigram_model.cc (Viterbi) and bpe_model.cc (score-ordered merges). The model comes
 * from tools/offline-mt/spm_json.py. Tested against the Python bindings in
 * sentencepiece.test.ts.
 */

export interface SpmModelJson {
  type: "unigram" | "bpe";
  byteFallback: boolean;
  unkId: number;
  /** [piece, score, type] */
  pieces: [string, number, number][];
  normalizer: {
    name: string;
    addDummyPrefix: boolean;
    removeExtraWhitespaces: boolean;
    escapeWhitespaces: boolean;
    /** Base64 precompiled_charsmap; empty for identity normalisation. */
    charsmap: string;
  };
}

const NORMAL = 1;
const UNKNOWN = 2;
const USER_DEFINED = 4;
const UNUSED = 5;
const SPACE_SYMBOL = "▁";
const UNK_PENALTY = 10;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Byte length of the UTF-8 character starting with `lead`. */
function utf8Len(lead: number): number {
  if (lead < 0x80) return 1;
  if (lead >= 0xf0) return 4;
  if (lead >= 0xe0) return 3;
  if (lead >= 0xc0) return 2;
  return 1;
}

/** sentencepiece normalizer.cc */
class Normalizer {
  private trie: Uint32Array | null = null;
  private pool: Uint8Array = new Uint8Array();
  private userDefined: Uint8Array[];

  constructor(
    private spec: SpmModelJson["normalizer"],
    userDefined: string[],
  ) {
    // User-defined symbols are never normalised (Normalizer::SetPrefixMatcher).
    this.userDefined = userDefined.map((s) => encoder.encode(s)).sort((a, b) => b.length - a.length);
    if (!spec.charsmap) return;
    const blob = base64ToBytes(spec.charsmap);
    const view = new DataView(blob.buffer, blob.byteOffset, blob.byteLength);
    const trieSize = view.getUint32(0, true);
    this.trie = new Uint32Array(trieSize / 4);
    for (let i = 0; i < this.trie.length; i++) this.trie[i] = view.getUint32(4 + i * 4, true);
    this.pool = blob.subarray(4 + trieSize);
  }

  /** Longest charsmap rule matching at `pos`: [replacement bytes, input bytes consumed]. */
  private prefix(input: Uint8Array, pos: number): [Uint8Array, number] {
    for (const sym of this.userDefined) {
      if (sym.length && pos + sym.length <= input.length && sym.every((b, i) => input[pos + i] === b)) {
        return [sym, sym.length];
      }
    }
    let longest = 0;
    let value = 0;
    if (this.trie) {
      // Darts-clone commonPrefixSearch
      const trie = this.trie;
      let node = 0;
      let unit = trie[0];
      node ^= offset(unit);
      for (let i = pos; i < input.length; i++) {
        const c = input[i];
        node ^= c;
        unit = trie[node];
        if (unit === undefined || label(unit) !== c) break;
        node ^= offset(unit);
        if ((unit >>> 8) & 1) {
          longest = i - pos + 1;
          value = trie[node] & 0x7fffffff;
        }
      }
    }
    if (longest === 0) {
      const len = Math.min(utf8Len(input[pos]), input.length - pos);
      return [input.subarray(pos, pos + len), len];
    }
    let end = value;
    while (end < this.pool.length && this.pool[end] !== 0) end++;
    return [this.pool.subarray(value, end), longest];
  }

  normalize(text: string): string {
    const input = encoder.encode(text);
    const space = encoder.encode(this.spec.escapeWhitespaces ? SPACE_SYMBOL : " ");
    const out: number[] = [];
    let pos = 0;
    const isSpace = (b: Uint8Array) => b.length === 1 && b[0] === 0x20;

    if (this.spec.removeExtraWhitespaces) {
      while (pos < input.length) {
        const [rep, used] = this.prefix(input, pos);
        if (!isSpace(rep)) break;
        pos += used;
      }
    }
    if (pos >= input.length) return "";
    if (this.spec.addDummyPrefix) out.push(...space);

    let prevSpace = this.spec.removeExtraWhitespaces;
    while (pos < input.length) {
      const [rep, used] = this.prefix(input, pos);
      let start = 0;
      if (prevSpace) while (start < rep.length && rep[start] === 0x20) start++;
      if (start < rep.length) {
        for (let i = start; i < rep.length; i++) {
          if (this.spec.escapeWhitespaces && rep[i] === 0x20) out.push(...space);
          else out.push(rep[i]);
        }
        prevSpace = rep[rep.length - 1] === 0x20;
      }
      pos += used;
    }
    if (this.spec.removeExtraWhitespaces) {
      while (out.length >= space.length && space.every((b, i) => out[out.length - space.length + i] === b)) {
        out.length -= space.length;
      }
    }
    return decoder.decode(new Uint8Array(out));
  }
}

const label = (unit: number) => (unit & 0x800000ff) >>> 0;
const offset = (unit: number) => ((unit >>> 10) << ((unit & (1 << 9)) >>> 6)) >>> 0;

export interface Piece {
  piece: string;
  id: number;
}

export class SentencePiece {
  private normalizer: Normalizer;
  /** Pieces the encoders may produce: normal, user-defined and unused. */
  private vocab = new Map<string, number>();
  /** Every piece, for byte-fallback lookups. */
  private all = new Map<string, number>();
  private scores: number[];
  private types: number[];
  private maxLen = 1;
  private unkScore: number;
  private maxScore: number;

  constructor(private model: SpmModelJson) {
    this.scores = model.pieces.map((p) => p[1]);
    this.types = model.pieces.map((p) => p[2]);
    let min = Infinity;
    let max = -Infinity;
    model.pieces.forEach(([piece, score, type], id) => {
      this.all.set(piece, id);
      if (type === NORMAL || type === USER_DEFINED || type === UNUSED) {
        this.vocab.set(piece, id);
        this.maxLen = Math.max(this.maxLen, Array.from(piece).length);
      }
      if (type === NORMAL) {
        min = Math.min(min, score);
        max = Math.max(max, score);
      }
    });
    this.unkScore = Math.fround(min - UNK_PENALTY);
    this.maxScore = max;
    const userDefined = model.pieces.filter((p) => p[2] === USER_DEFINED).map((p) => p[0]);
    this.normalizer = new Normalizer(model.normalizer, userDefined);
  }

  normalize(text: string): string {
    return this.normalizer.normalize(text);
  }

  /** SentencePieceProcessor.encode(text, out_type=str), with ids. */
  encode(text: string): Piece[] {
    const normalized = this.normalizer.normalize(text);
    if (!normalized) return [];
    const raw = this.model.type === "unigram" ? this.unigram(normalized) : this.bpe(normalized);

    // Consecutive unknown characters come out as one unknown piece.
    const merged: Piece[] = [];
    for (const p of raw) {
      const last = merged[merged.length - 1];
      if (p.id === this.model.unkId && last?.id === this.model.unkId) last.piece += p.piece;
      else merged.push({ ...p });
    }
    if (!this.model.byteFallback) return merged;
    return merged.flatMap((p) =>
      p.id !== this.model.unkId
        ? [p]
        : Array.from(encoder.encode(p.piece), (b) => {
            const piece = `<0x${b.toString(16).toUpperCase().padStart(2, "0")}>`;
            return { piece, id: this.all.get(piece) ?? this.model.unkId };
          }),
    );
  }

  /** unigram_model.cc EncodeOptimized: best-scoring segmentation. */
  private unigram(text: string): Piece[] {
    const chars = Array.from(text);
    const n = chars.length;
    const best = Array.from({ length: n + 1 }, () => ({ score: 0, start: -1, id: -1 }));
    for (let s = 0; s < n; s++) {
      const base = best[s].score;
      let single = false;
      let piece = "";
      for (let len = 1; len <= Math.min(this.maxLen, n - s); len++) {
        piece += chars[s + len - 1];
        const id = this.vocab.get(piece);
        if (id === undefined || this.types[id] === UNUSED) continue;
        const score =
          this.types[id] === USER_DEFINED
            ? Math.fround(encoder.encode(piece).length * this.maxScore - 0.1)
            : this.scores[id];
        const candidate = Math.fround(score + base);
        const target = best[s + len];
        if (target.start === -1 || candidate > target.score) Object.assign(target, { score: candidate, start: s, id });
        if (len === 1) single = true;
      }
      if (!single) {
        const candidate = Math.fround(this.unkScore + base);
        const target = best[s + 1];
        if (target.start === -1 || candidate > target.score) {
          Object.assign(target, { score: candidate, start: s, id: this.model.unkId });
        }
      }
    }
    const out: Piece[] = [];
    for (let end = n; end > 0; end = best[end].start) {
      out.push({ piece: chars.slice(best[end].start, end).join(""), id: best[end].id });
    }
    return out.reverse();
  }

  /** bpe_model.cc Encode: repeatedly merge the best-scoring adjacent pair. */
  private bpe(text: string): Piece[] {
    const userDefined = this.model.pieces.filter((p) => p[2] === USER_DEFINED).map((p) => p[0]);
    const symbols: { piece: string; prev: number; next: number }[] = [];
    for (let i = 0; i < text.length; ) {
      const sym =
        userDefined.filter((u) => u && text.startsWith(u, i)).sort((a, b) => b.length - a.length)[0] ??
        String.fromCodePoint(text.codePointAt(i)!);
      symbols.push({ piece: sym, prev: symbols.length - 1, next: symbols.length + 1 });
      i += sym.length;
    }
    if (symbols.length) symbols[symbols.length - 1].next = -1;

    interface Pair {
      left: number;
      right: number;
      score: number;
      size: number;
    }
    // Max-heap: higher score first, then the leftmost pair.
    const heap: Pair[] = [];
    const before = (a: Pair, b: Pair) => a.score > b.score || (a.score === b.score && a.left < b.left);
    const push = (p: Pair) => {
      heap.push(p);
      for (let i = heap.length - 1; i > 0; ) {
        const parent = (i - 1) >> 1;
        if (!before(heap[i], heap[parent])) break;
        [heap[i], heap[parent]] = [heap[parent], heap[i]];
        i = parent;
      }
    };
    const pop = (): Pair => {
      const top = heap[0];
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ; ) {
          const l = 2 * i + 1;
          const r = l + 1;
          let m = i;
          if (l < heap.length && before(heap[l], heap[m])) m = l;
          if (r < heap.length && before(heap[r], heap[m])) m = r;
          if (m === i) break;
          [heap[i], heap[m]] = [heap[m], heap[i]];
          i = m;
        }
      }
      return top;
    };

    const revMerge = new Map<string, [string, string]>();
    const addPair = (left: number, right: number) => {
      if (left === -1 || right === -1) return;
      const piece = symbols[left].piece + symbols[right].piece;
      const id = this.vocab.get(piece);
      if (id === undefined) return;
      push({ left, right, score: this.scores[id], size: piece.length });
      if (this.types[id] === UNUSED) revMerge.set(piece, [symbols[left].piece, symbols[right].piece]);
    };
    for (let i = 1; i < symbols.length; i++) addPair(i - 1, i);

    while (heap.length) {
      const top = pop();
      const l = symbols[top.left];
      const r = symbols[top.right];
      if (!l.piece || !r.piece || l.piece.length + r.piece.length !== top.size) continue;
      l.piece += r.piece;
      r.piece = "";
      l.next = r.next;
      if (r.next !== -1) symbols[r.next].prev = top.left;
      addPair(l.prev, top.left);
      addPair(top.left, l.next);
    }

    const out: Piece[] = [];
    const resegment = (w: string) => {
      const id = this.vocab.get(w);
      if (id === undefined || this.types[id] !== UNUSED) {
        out.push({ piece: w, id: id ?? this.model.unkId });
        return;
      }
      const split = revMerge.get(w);
      if (!split) out.push({ piece: w, id });
      else split.forEach(resegment);
    };
    for (let i = 0; i !== -1 && i < symbols.length; i = symbols[i].next) resegment(symbols[i].piece);
    return out;
  }
}

export const PIECE_TYPES = { NORMAL, UNKNOWN, USER_DEFINED, UNUSED };
