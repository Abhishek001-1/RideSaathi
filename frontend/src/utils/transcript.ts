/**
 * Joining the pieces a browser recogniser returns into one sentence.
 *
 * Chrome on Android (continuous mode) often returns each new result as the whole
 * sentence so far: "take me", then "take me to MG Road". Simply joining them gives
 * "take me take me to MG Road", which reads as garbled and gets marked unclear.
 * Desktop Chrome and Edge return separate pieces ("take me", "to MG Road"), which
 * must still be joined. These helpers handle both.
 */

/** Lower case, no punctuation or symbols, single spaces: for comparing, never for display. */
export const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[\p{P}\p{S}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

export interface Piece {
  text: string;
  /** 0 when the browser does not report confidence. */
  confidence: number;
}

/**
 * Add one finished piece to the sentence so far.
 * - If it repeats everything so far and adds more, it replaces everything (Android).
 * - If it repeats and extends only the last piece, it replaces that piece.
 * - If it is exactly the last piece again, it is dropped (a re-sent result).
 * - Otherwise it is a new piece and is appended.
 */
export function addPiece(pieces: Piece[], next: Piece): Piece[] {
  const n = normalize(next.text);
  if (!n) return pieces;
  if (!pieces.length) return [next];
  const all = normalize(pieces.map((p) => p.text).join(" "));
  const last = normalize(pieces[pieces.length - 1].text);
  if (n === last || n === all) return pieces;
  if (n.startsWith(`${all} `)) return [next];
  if (n.startsWith(`${last} `)) return [...pieces.slice(0, -1), next];
  return [...pieces, next];
}

/** The sentence: finished pieces plus the words still being recognised. */
export function joinSentence(pieces: Piece[], interim: string): string {
  const finals = pieces.map((p) => p.text).join(" ").replace(/\s+/g, " ").trim();
  const live = interim.replace(/\s+/g, " ").trim();
  if (!live) return finals;
  if (!finals) return live;
  const nf = normalize(finals);
  const nl = normalize(live);
  // Android's in-progress text often repeats the finished part too.
  if (nl === nf || nl.startsWith(`${nf} `)) return live;
  if (nf.endsWith(` ${nl}`) || nf === nl) return finals;
  return `${finals} ${live}`;
}
