/**
 * IndicTrans2 pre- and post-processing, ported from IndicTransToolkit's IndicProcessor
 * (MIT, Varun Gumma) and indic-nlp-library (MIT, Anoop Kunchukuttan).
 *
 * The reference is tools/offline-mt/indic_processor_ref.py; __fixtures__/indic-processor.json
 * holds its output for ~400 sentences in all 22 languages and the tests require an exact
 * match. Like the reference, script normalisation follows upstream indic-nlp-library (what
 * the model was trained with), not the toolkit's fork, which turns "9:30" into "\1ः30".
 *
 * Python regex classes (\s, \w, \d, str.strip, punctuation sets) differ from JavaScript's,
 * so they come from indicTables.json, generated from the Python libraries.
 */
import tables from "./indicTables.json";

import { B, D, W, WS, body, cls, hex, inRanges, pyStrip, rep } from "./pyRegex";
import { mosesDetokenize, mosesNormalize, mosesTokenize } from "./moses";

export { pySplit, pyStrip, rep } from "./pyRegex";

/** str.strip(" "): spaces only. */
const stripSpaces = (s: string) => s.replace(/^ +| +$/g, "");

// --- Language codes -------------------------------------------------------------------

/** FLORES-200 code -> ISO code used by the normaliser, tokenizer and transliterator. */
export const FLORES_TO_ISO: Record<string, string> = {
  asm_Beng: "as", awa_Deva: "hi", ben_Beng: "bn", bho_Deva: "hi", brx_Deva: "hi",
  doi_Deva: "hi", eng_Latn: "en", gom_Deva: "kK", gon_Deva: "hi", guj_Gujr: "gu",
  hin_Deva: "hi", hne_Deva: "hi", kan_Knda: "kn", kas_Arab: "ur", kas_Deva: "hi",
  kha_Latn: "en", lus_Latn: "en", mag_Deva: "hi", mai_Deva: "hi", mal_Mlym: "ml",
  mar_Deva: "mr", mni_Beng: "bn", mni_Mtei: "hi", npi_Deva: "ne", ory_Orya: "or",
  pan_Guru: "pa", san_Deva: "hi", sat_Olck: "or", snd_Arab: "ur", snd_Deva: "hi",
  tam_Taml: "ta", tel_Telu: "te", urd_Arab: "ur", unr_Deva: "hi",
};
const isoOf = (flores: string) => FLORES_TO_ISO[flores] ?? "hi";

// --- Punctuation normalisation (toolkit _punc_norm) -------------------------------------

type Repl = string | ((match: string) => string);
const PUNC_REPLACEMENTS: [RegExp, Repl][] = [
  [/\r/gu, ""],
  [new RegExp(`\\(${WS}*`, "gu"), "("],
  [new RegExp(`${WS}*\\)`, "gu"), ")"],
  [new RegExp(`${WS}:${WS}?`, "gu"), ":"],
  [new RegExp(`${WS};${WS}?`, "gu"), ";"],
  [/[`´‘‚’]/gu, "'"],
  [/[„“”«»]/gu, '"'],
  [/[–—]/gu, "-"],
  [/\.\.\./gu, "..."],
  [/\u00a0%/gu, "%"],
  [/nº\u00a0/gu, "nº "],
  [/\u00a0ºC/gu, " ºC"],
  [/\u00a0[?!;]/gu, (m) => pyStrip(m)],
  [/,\u00a0/gu, ", "],
];

export function puncNorm(text: string): string {
  for (const [pattern, repl] of PUNC_REPLACEMENTS) {
    text = typeof repl === "string" ? text.replace(pattern, () => repl) : text.replace(pattern, repl);
  }
  text = text.replace(/[ ]{2,}/gu, " ");
  text = text.replace(/\) ([.!:?;,])/gu, ")$1");
  text = text.replace(new RegExp(`(${D}) %`, "gu"), "$1%");
  text = text.replace(/"([,.]+)/gu, '$1"');
  text = text.replace(new RegExp(`(${D})\u00a0(${D})`, "gu"), "$1.$2");
  return pyStrip(text);
}

// --- Digits and placeholders ----------------------------------------------------------

const DIGIT_SETS = [
  "০૦೦०٠꯰୦੦᱐۰",
  "১૧१೧۱꯱୧੧᱑౧",
  "২૨२೨۲꯲୨੨᱒౨",
  "৩૩३೩۳꯳୩੩᱓౩",
  "৪૪४೪۴꯴୪੪᱔౪",
  "৫૫५೫۵꯵୫੫᱕౫",
  "৬૬६೬۶꯶୬੬᱖౬",
  "৭૭७೭۷꯷୭੭᱗౭",
  "৮૮८೮۸꯸୮੮᱘౮",
  "৯૯९೯۹꯹୯੯᱙౯",
];
const DIGIT_MAP = new Map<string, string>();
DIGIT_SETS.forEach((chars, d) => Array.from(chars).forEach((c) => DIGIT_MAP.set(c, String(d))));

/** Indic digits -> ASCII (the toolkit's str.translate table). */
export const toAsciiDigits = (text: string) => Array.from(text, (c) => DIGIT_MAP.get(c) ?? c).join("");

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}/gu;
const URL_PATTERN = new RegExp(
  `${B}(?<![${body(tables.pyWord)}/.])(?:(?:https?|ftp)://)?(?:(?:[${body(tables.pyWord)}-]+\\.)+(?!\\.))` +
    `(?:[${body(tables.pyWord)}/\\-?#&=%.]+)+(?!\\.${W}+)${B}`,
  "gu",
);
const NUMERAL_PATTERN = new RegExp(
  `(~?${D}+\\.?${D}*${WS}?%?${WS}?-?${WS}?~?${D}+\\.?${D}*${WS}?%|~?${D}+%|` +
    `${D}+[-/.,:']${D}+[-/.,:'+]${D}+(?:\\.${D}+)?|${D}+[-/.:'+]${D}+(?:\\.${D}+)?)`,
  "gu",
);
const OTHER_PATTERN = new RegExp(`[A-Za-z0-9]*[#|@]${W}+`, "gu");

// Kept exactly as in the toolkit, including the missing comma that joins two entries.
const INDIC_FAILURE_CASES = [
  "آی ڈی ", "ꯑꯥꯏꯗꯤ", "आईडी", "आई . डी . ", "आई . डी .", "आई. डी. ", "आई. डी.",
  "आय. डी. ", "आय. डी.", "आय . डी . ",
  "आय . डी ." + "आइ . डी . ",
  "आइ . डी .", "आइ. डी. ", "आइ. डी.", "ऐटि", "آئی ڈی ", "ᱟᱭᱰᱤ ᱾", "आयडी", "ऐडि", "आइडि", "ᱟᱭᱰᱤ",
];

function placeholderKeys(n: number): string[] {
  const keys = [
    `<ID${n}>`, `< ID${n} >`, `[ID${n}]`, `[ ID${n} ]`, `[ID ${n}]`, `<ID${n}]`, `< ID${n}]`, `<ID${n} ]`,
    `<id${n}>`, `< id${n} >`, `[id${n}]`, `[ id${n} ]`, `[id ${n}]`, `<id${n}]`, `< id${n}]`, `<id${n} ]`,
  ];
  for (const c of INDIC_FAILURE_CASES) {
    keys.push(
      `<${c}${n}>`, `< ${c}${n} >`, `< ${c} ${n} >`, `<${c} ${n}]`, `< ${c} ${n} ]`,
      `[${c}${n}]`, `[${c} ${n}]`, `[ ${c}${n} ]`, `[ ${c} ${n} ]`, `${c} ${n}`, `${c}${n}`,
    );
  }
  return keys;
}

/** Compares by code point, like Python's sorted() on str. */
function byCodePoint(a: string, b: string): number {
  const x = Array.from(a);
  const y = Array.from(b);
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i].codePointAt(0)! - y[i].codePointAt(0)!;
    if (d) return d;
  }
  return x.length - y.length;
}

/** Placeholder key -> original text, in insertion order (a Python dict). */
export type EntityMap = Map<string, string>;

export function wrapWithPlaceholders(text: string): { text: string; entities: EntityMap } {
  let serial = 1;
  const entities: EntityMap = new Map();
  for (const pattern of [EMAIL_PATTERN, URL_PATTERN, NUMERAL_PATTERN, OTHER_PATTERN]) {
    const found = [...new Set(Array.from(text.matchAll(pattern), (m) => m[0]))].sort(byCodePoint);
    for (const match of found) {
      if (pattern === URL_PATTERN && rep(match, ".", "").length < 4) continue;
      if (pattern === NUMERAL_PATTERN && rep(rep(rep(match, " ", ""), ".", ""), ":", "").length < 4) continue;
      for (const key of placeholderKeys(serial)) entities.set(key, match);
      text = rep(text, match, `<ID${serial}>`);
      serial++;
    }
  }
  text = text.replace(new RegExp(`${WS}+`, "gu"), " ");
  return { text: rep(rep(text, ">/", ">"), "]/", "]"), entities };
}

// --- Script normalisation (upstream indic-nlp-library) ------------------------------

const replaceAll = (text: string, pairs: [string, string][]) => pairs.reduce((t, [a, b]) => rep(t, a, b), text);

function baseNormalize(text: string): string {
  text = replaceAll(text, [["\ufeff", ""], ["\ufffe", ""], ["\u2060", ""], ["\u00ad", ""]]);
  text = replaceAll(text, [["\u200b", " "], ["\u00a0", " "], ["\u200c", ""], ["\u200d", ""]]);
  return normalizePunctuations(text);
}

/** NormalizerI._normalize_punctuations */
const normalizePunctuations = (text: string) =>
  replaceAll(text, [
    ["\ufeff", ""], ["„", '"'], ["“", '"'], ["”", '"'], ["–", "-"], ["—", " - "], ["´", "'"], ["‘", "'"],
    ["‚", "'"], ["’", "'"], ["''", '"'], ["´´", '"'], ["…", "..."],
  ]);

/** A colon after a letter of the script becomes the script's visarga. */
function visarga(text: string, blockStart: number): string {
  const pattern = new RegExp(`([${hex(blockStart)}-${hex(blockStart + 0x7f)}]):`, "gu");
  return text.replace(pattern, (_m, ch: string) => ch + String.fromCodePoint(blockStart + 0x03));
}

const nukta = (pairs: [string, string][], mark: string): [string, string][] => pairs.map(([a, b]) => [a, b + mark]);

function devanagari(text: string): string {
  text = rep(baseNormalize(text), "ॲ", "ए");
  text = replaceAll(
    text,
    nukta(
      [
        ["ऩ", "न"], ["ऱ", "र"], ["ऴ", "ळ"], ["क़", "क"],
        ["ख़", "ख"], ["ग़", "ग"], ["ज़", "ज"], ["ड़", "ड"],
        ["ढ़", "ढ"], ["फ़", "फ"], ["य़", "य"],
      ],
      "़",
    ),
  );
  return visarga(rep(text, "|", "।"), 0x0900);
}

function gurmukhi(text: string): string {
  text = replaceAll(text, [
    ["ਅਾ", "ਆ"], ["ੲਿ", "ਇ"], ["ੲੀ", "ਈ"],
    ["ੳੁ", "ਉ"], ["ੳੂ", "ਊ"], ["ੲੇ", "ਏ"],
    ["ਅੈ", "ਐ"], ["ੳੋ", "ਓ"], ["ਅੌ", "ਔ"],
  ]);
  text = replaceAll(baseNormalize(text), [
    ...nukta(
      [["ਲ਼", "ਲ"], ["ਸ਼", "ਸ"], ["ਖ਼", "ਖ"], ["ਗ਼", "ਗ"], ["ਜ਼", "ਜ"], ["ਫ਼", "ਫ"]],
      "਼",
    ),
    ["੤", "।"], ["੥", "॥"], ["|", "।"],
  ]);
  return visarga(text, 0x0a00);
}

const gujarati = (text: string) =>
  visarga(replaceAll(baseNormalize(text), [["૤", "।"], ["૥", "॥"]]), 0x0a80);

const oriya = (text: string) =>
  visarga(
    replaceAll(baseNormalize(text), [
      ["ଅା", "ଆ"], ["ଏୗ", "ଐ"], ["ଓୗ", "ଔ"],
      ...nukta([["ଡ଼", "ଡ"], ["ଢ଼", "ଢ"]], "଼"),
      ["୤", "।"], ["୥", "॥"], ["୼", "।"], ["ଵ", "ବ"],
      ["ୈ", "୘"], ["ୋ", "ୋ"], ["ୌ", "ୌ"],
    ]),
    0x0b00,
  );

const bengali = (text: string) =>
  visarga(
    replaceAll(baseNormalize(text), [
      ...nukta([["ড়", "ড"], ["ঢ়", "ঢ"], ["য়", "য"]], "়"),
      ["৤", "।"], ["৥", "॥"], ["|", "।"], ["৷", "।"],
      ["ো", "ো"], ["ৌ", "ৌ"],
    ]),
    0x0980,
  );

const tamil = (text: string) =>
  visarga(
    replaceAll(baseNormalize(text), [
      ["௤", "।"], ["௥", "॥"],
      ["ஔ", "ஔ"], ["ொ", "ொ"], ["ோ", "ோ"], ["ௌ", "ௌ"],
    ]),
    0x0b80,
  );

const telugu = (text: string) =>
  visarga(replaceAll(baseNormalize(text), [["౤", "।"], ["౥", "॥"], ["ై", "ై"]]), 0x0c00);

const kannada = (text: string) =>
  visarga(
    replaceAll(baseNormalize(text), [
      ["೤", "।"], ["೥", "॥"],
      ["ೀ", "ೀ"], ["ೇ", "ೇ"], ["ೈ", "ೈ"],
      ["ೊ", "ೊ"], ["ೋ", "ೋ"],
    ]),
    0x0c80,
  );

function malayalam(text: string): string {
  // Old chillu encoding first: the base step drops the zero-width joiner.
  text = replaceAll(text, [
    ["ണ്\u200d", "ൺ"], ["ന്\u200d", "ൻ"], ["ര്\u200d", "ർ"],
    ["ല്\u200d", "ൽ"], ["ള്\u200d", "ൾ"], ["ക്\u200d", "ൿ"],
  ]);
  text = replaceAll(baseNormalize(text), [
    ["൤", "।"], ["൥", "॥"],
    ["ൊ", "ൊ"], ["ോ", "ോ"], ["ൌ", "ൌ"], ["ൗ", "ൌ"],
  ]);
  return visarga(text, 0x0d00);
}

// urduhack, as vendored in indic-nlp-library-itt (UrduNormalizer, remove_nuktas=True).
const URDU_ALL = cls(tables.urduAll);
const URDU_NO_HAMZA = cls(tables.urduAllExceptHamza);
const URDU_PUNCT = cls(tables.urduAllPunct);
const URDU_NOT_AFTER_PUNCT = cls(tables.urduNotAfterPunct, "\\u{10000}-\\u{10ffff}");
const ASCII_LETTER = cls(tables.asciiLetterI);
const URDU_RULES: RegExp[] = [
  new RegExp(`(?<=${URDU_ALL})(?=[0-9])`, "gu"), // digits_space
  new RegExp(`(?<=[0-9])(?=${URDU_NO_HAMZA})`, "gu"),
  new RegExp(`(?<=${URDU_ALL})(?=${URDU_PUNCT})`, "gu"), // all_punctuations_space
  new RegExp(`(?<=${URDU_PUNCT})(?=${URDU_NOT_AFTER_PUNCT})`, "gu"),
  new RegExp(`(?<=${URDU_ALL})(?=${ASCII_LETTER})`, "gu"), // english_characters_space
  new RegExp(`(?<=${ASCII_LETTER})(?=${URDU_ALL})`, "gu"),
];
const URDU_CHAR_MAP = new Map(Object.entries(tables.urduCharMap));

function urdu(text: string): string {
  text = normalizePunctuations(text);
  // normalize_whitespace
  text = text.replace(/(?:\r\n|[\n\v])+/gu, "\n");
  // (?!\n)\s+ only checks the first character: the run may still contain newlines.
  text = pyStrip(text.replace(new RegExp(`(?!\\n)${WS}+`, "gu"), " "));
  text = Array.from(text)
    .filter((c) => !inRanges(tables.urduDiacritics, c.codePointAt(0)!))
    .map((c) => URDU_CHAR_MAP.get(c) ?? c)
    .join("");
  text = replaceAll(text, tables.urduCombine as [string, string][]);
  for (const rule of URDU_RULES) text = text.replace(rule, " ");
  return text;
}

const NORMALIZERS: Record<string, (text: string) => string> = {
  hi: devanagari, mr: devanagari, sa: devanagari, kK: devanagari, ne: devanagari, sd: devanagari,
  ur: urdu, pa: gurmukhi, gu: gujarati, bn: bengali, as: bengali,
  or: oriya, ml: malayalam, kn: kannada, ta: tamil, te: telugu,
};

export const normalizeScript = (text: string, iso: string) => (NORMALIZERS[iso] ?? baseNormalize)(text);

// --- Tokenize, transliterate, detokenize (indic-nlp-library) -----------------------

const INDIC_TOK = new RegExp(`(${cls(tables.indicTokPunct)})`, "gu");
const URDU_TOK = new RegExp(`(${cls(tables.urduTokPunct)})`, "gu");
const NUM_SEQ = /([0-9]+ [,.:/] )+[0-9]+/gu;

export function trivialTokenize(text: string, iso: string): string[] {
  const tok = rep(text, "\t", " ").replace(iso === "ur" ? URDU_TOK : INDIC_TOK, " $1 ");
  let s = stripSpaces(tok.replace(/[ ]+/gu, " "));
  if (iso === "ur") return s.split(" ");
  // Keep numbers and dates together.
  const parts: string[] = [];
  let prev = 0;
  for (const m of s.matchAll(NUM_SEQ)) {
    const start = m.index!;
    if (start > prev) parts.push(s.slice(prev, start));
    parts.push(rep(m[0], " ", ""));
    prev = start + m[0].length;
  }
  parts.push(s.slice(prev));
  s = parts.join("");
  return s.split(" ");
}

const SCRIPT_START: Record<string, number> = {
  pa: 0x0a00, gu: 0x0a80, or: 0x0b00, ta: 0x0b80, te: 0x0c00, kn: 0x0c80, ml: 0x0d00, si: 0x0d80,
  hi: 0x0900, mr: 0x0900, kK: 0x0900, sa: 0x0900, ne: 0x0900, sd: 0x0900, bn: 0x0980, as: 0x0980,
};

/** Tamil has no voiced or aspirated plosives: map to the plain ones. */
function tamilOffset(offset: number): number {
  if (offset >= 0x15 && offset <= 0x28 && offset !== 0x1c && !((offset - 0x15) % 5 === 0 || (offset - 0x15) % 5 === 4)) {
    offset = 0x15 + 5 * Math.floor((offset - 0x15) / 5);
  }
  if (offset === 0x2b || offset === 0x2c || offset === 0x2d) offset = 0x2a;
  if (offset === 0x36) offset = 0x37;
  return offset;
}

/** UnicodeIndicTransliterator.transliterate: Brahmic scripts share one block layout. */
export function transliterate(text: string, from: string, to: string): string {
  const src = SCRIPT_START[from];
  const dst = SCRIPT_START[to];
  if (src === undefined || dst === undefined) return text;
  let out = "";
  for (const c of text) {
    const offset = c.codePointAt(0)! - src;
    if (offset >= 0 && offset <= 0x6f && c !== "।" && c !== "॥") {
      out += String.fromCodePoint(dst + (to === "ta" ? tamilOffset(offset) : offset));
    } else out += c;
  }
  return out;
}

const LEFT_ATTACH = /[ ]([!%)\]},.:;>?।॥])/gu;
const RIGHT_ATTACH = /([#$([{<@])[ ]/gu;
const BOTH_ATTACH = /[ ]([-/\\])[ ]/gu;

export function trivialDetokenize(text: string): string {
  let s = text;
  // Numbers and dates. As in indic-nlp-library, a sequence at the very start is left alone.
  const parts: string[] = [];
  let prev = 0;
  for (const m of s.matchAll(NUM_SEQ)) {
    const start = m.index!;
    if (start > prev) {
      parts.push(s.slice(prev, start));
      parts.push(rep(m[0], " ", ""));
      prev = start + m[0].length;
    }
  }
  parts.push(s.slice(prev));
  s = parts.join("");

  s = s.replace(BOTH_ATTACH, "$1").replace(LEFT_ATTACH, "$1").replace(RIGHT_ATTACH, "$1");
  // Quotes alternate between attaching right and left.
  for (const punc of ["'", '"', "`"]) {
    let count = 0;
    let out = "";
    for (const c of s) {
      if (c === punc) out += count++ % 2 === 0 ? "@RA" : "@LA";
      else out += c;
    }
    s = rep(rep(rep(rep(out, "@RA ", punc), " @LA", punc), "@RA", punc), "@LA", punc);
  }
  return s;
}

// --- The pipeline -------------------------------------------------------------------

export interface Prepared {
  /** "src_lang tgt_lang text", ready for the tokenizer. */
  text: string;
  entities: EntityMap;
}

const NO_TRANSLIT_SCRIPTS = new Set(["Arab", "Aran", "Olck", "Mtei", "Latn"]);

/** IndicProcessor.preprocess_batch for one sentence (Indic sources only). */
export function preprocess(sentence: string, srcLang: string, tgtLang: string, isTarget = false): Prepared {
  const iso = isoOf(srcLang);
  let s = toAsciiDigits(puncNorm(sentence));
  const wrapped = wrapWithPlaceholders(s);
  s = wrapped.text;

  if (iso === "en") {
    const english = pyStrip(mosesTokenize(mosesNormalize(pyStrip(s))).join(" "));
    return { text: isTarget ? english : `${srcLang} ${tgtLang} ${english}`, entities: wrapped.entities };
  }

  let joined = trivialTokenize(normalizeScript(pyStrip(s), iso), iso).join(" ");
  if (!NO_TRANSLIT_SCRIPTS.has(srcLang.split("_")[1])) {
    joined = rep(transliterate(joined, iso, "hi"), " ् ", "्");
  }
  joined = pyStrip(joined);
  return { text: isTarget ? joined : `${srcLang} ${tgtLang} ${joined}`, entities: wrapped.entities };
}

/** IndicProcessor.postprocess_batch for one sentence. */
export function postprocess(sentence: string, lang: string, entities: EntityMap): string {
  const [langCode, script] = lang.split("_", 2);
  const iso = isoOf(lang);
  let s = sentence;
  if (script === "Arab" || script === "Aran") {
    s = replaceAll(s, [[" ؟", "؟"], [" ۔", "۔"], [" ،", "،"], ["ٮ۪", "ؠ"]]);
  }
  if (langCode === "ory") s = rep(s, "ଯ଼", "ୟ");
  for (const [k, v] of entities) s = rep(s, k, v);
  if (lang === "eng_Latn") return mosesDetokenize(s.split(" "));
  return trivialDetokenize(transliterate(s, "hi", iso));
}
