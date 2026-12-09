/**
 * The English steps of IndicTransToolkit's IndicProcessor, ported from sacremoses (MIT;
 * itself a port of the Moses Perl scripts):
 *
 *   MosesPunctNormalizer().normalize(text)              -> mosesNormalize
 *   MosesTokenizer(lang="en").tokenize(text, escape=False) -> mosesTokenize
 *   MosesDetokenizer(lang="en").detokenize(tokens)      -> mosesDetokenize
 *
 * Only the English paths with those default options. Character classes (Perl Unicode
 * properties, Python's \s and \d) come from mosesTables.json and indicTables.json, generated
 * by tools/offline-mt; __fixtures__/moses.json holds sacremoses' output for the tests.
 */
import { D, WS, body, inRanges, pySplit, pyStrip } from "./pyRegex";
import t from "./mosesTables.json";

type Sub = [RegExp, string | ((...m: string[]) => string)];
const apply = (text: string, subs: Sub[]) => subs.reduce((s, [re, to]) => s.replace(re, to as string), text);

// --- MosesPunctNormalizer (lang="en", penn=True, norm_quote_commas, norm_numbers) ----------

const NB = "\u{a0}";
const NORMALIZE: Sub[] = [
  // EXTRA_WHITESPACE
  [/\r/g, ""],
  [/\(/g, " ("],
  [/\)/g, ") "],
  [/ +/g, " "],
  [/\) ([.!:?;,])/g, ")$1"],
  [/\( /g, "("],
  [/ \)/g, ")"],
  [new RegExp(`(${D}) %`, "gu"), "$1%"],
  [/ :/g, ":"],
  [/ ;/g, ";"],
  // NORMALIZE_UNICODE_IF_NOT_PENN (inserted second because penn=True)
  [/`/g, "'"],
  [/''/g, ' " '],
  // NORMALIZE_UNICODE
  [/„/g, '"'],
  [/“/g, '"'],
  [/”/g, '"'],
  [/–/g, "-"],
  [/—/g, " - "],
  [/ +/g, " "],
  [/´/g, "'"],
  [/([a-zA-Z])‘([a-zA-Z])/g, "$1'$2"],
  [/([a-zA-Z])’([a-zA-Z])/g, "$1'$2"],
  [/‘/g, "'"],
  [/‚/g, "'"],
  [/’/g, "'"],
  [/''/g, '"'],
  [/´´/g, '"'],
  [/…/g, "..."],
  // FRENCH_QUOTES
  [new RegExp(`${NB}«${NB}`, "gu"), '"'],
  [new RegExp(`«${NB}`, "gu"), '"'],
  [/«/g, '"'],
  [new RegExp(`${NB}»${NB}`, "gu"), '"'],
  [new RegExp(`${NB}»`, "gu"), '"'],
  [/»/g, '"'],
  // HANDLE_PSEUDO_SPACES
  [new RegExp(`${NB}%`, "gu"), "%"],
  [new RegExp(`nº${NB}`, "gu"), "nº "],
  [new RegExp(`${NB}:`, "gu"), ":"],
  [new RegExp(`${NB}ºC`, "gu"), " ºC"],
  [new RegExp(`${NB}cm`, "gu"), " cm"],
  [new RegExp(`${NB}\\?`, "gu"), "?"],
  [new RegExp(`${NB}!`, "gu"), "!"],
  [new RegExp(`${NB};`, "gu"), ";"],
  [new RegExp(`,${NB}`, "gu"), ", "],
  [/ +/g, " "],
  // EN_QUOTATION_FOLLOWED_BY_COMMA
  [/"([,.]+)/g, '$1"'],
  // OTHER (norm_numbers)
  [new RegExp(`(${D})${NB}(${D})`, "gu"), "$1.$2"],
];

export const mosesNormalize = (text: string): string => pyStrip(apply(text, NORMALIZE));

// --- MosesTokenizer (lang="en"), tokenize(text, escape=False) -------------------------------

const IsN = body(t.tokIsN);
const IsAlnum = body(t.tokIsAlnum);
const IsAlpha = body(t.tokIsAlpha);
const PAD_NOT_ISALNUM = new RegExp(`([^${IsAlnum}${WS.slice(1, -1)}.'\`,\\-])`, "gu");
const COMMA_SEPARATE: Sub[] = [
  [new RegExp(`([^${IsN}])[,]`, "gu"), "$1 , "],
  [new RegExp(`[,]([^${IsN}])`, "gu"), " , $1"],
  [new RegExp(`([${IsN}])[,]$`, "gu"), "$1 , "],
];
const ENGLISH_SPECIFIC_APOSTROPHE: Sub[] = [
  [new RegExp(`([^${IsAlpha}])[']([^${IsAlpha}])`, "gu"), "$1 ' $2"],
  [new RegExp(`([^${IsAlpha}${IsN}])[']([${IsAlpha}])`, "gu"), "$1 ' $2"],
  [new RegExp(`([${IsAlpha}])[']([^${IsAlpha}])`, "gu"), "$1 ' $2"],
  [new RegExp(`([${IsAlpha}])[']([${IsAlpha}])`, "gu"), "$1 '$2"],
  [new RegExp(`([${IsN}])[']([s])`, "gu"), "$1 '$2"],
];
const DEDUPLICATE_SPACE = new RegExp(`${WS}+`, "gu");
const ASCII_JUNK = /[\x00-\x1f]/g;
const TRAILING_DOT_APOSTROPHE = /\.' ?$/;

const NONBREAKING = new Set<string>(t.nonbreakingPrefixes);
const NUMERIC_ONLY = new Set<string>(t.numericOnlyPrefixes);
const firstChar = (s: string) => String.fromCodePoint(s.codePointAt(0)!);
const isLower = (s: string) => Array.from(s).every((c) => inRanges(t.tokIsLower, c.codePointAt(0)!));
const isAnyAlpha = (s: string) => Array.from(s).some((c) => inRanges(t.tokIsAlpha, c.codePointAt(0)!));

function handlesNonbreakingPrefixes(text: string): string {
  const tokens = pySplit(text);
  const n = tokens.length;
  tokens.forEach((token, i) => {
    // re.search(r"^(\S+)\.$", token): the tokens hold no whitespace.
    const chars = Array.from(token);
    if (chars.length < 2 || chars[chars.length - 1] !== ".") return;
    const prefix = chars.slice(0, -1).join("");
    if (
      (prefix.includes(".") && isAnyAlpha(prefix)) ||
      (NONBREAKING.has(prefix) && !NUMERIC_ONLY.has(prefix)) ||
      (i !== n - 1 && tokens[i + 1] && isLower(firstChar(tokens[i + 1])))
    ) {
      // keep
    } else if (NUMERIC_ONLY.has(prefix) && i + 1 < n && /^[0-9]+/.test(tokens[i + 1])) {
      // keep
    } else {
      tokens[i] = `${prefix} .`;
    }
  });
  return tokens.join(" ");
}

export function mosesTokenize(input: string): string[] {
  let text = input.replace(DEDUPLICATE_SPACE, " ").replace(ASCII_JUNK, "");
  text = pyStrip(text);
  text = text.replace(PAD_NOT_ISALNUM, " $1 ");
  // replace_multidots
  const source = text;
  text = text.replace(/\.{2,}/g, (m: string, offset: number) => {
    const marker = ` ${"DOT".repeat(m.length)}MULTI`;
    return offset + m.length < source.length ? `${marker} ` : marker;
  });
  text = apply(text, COMMA_SEPARATE);
  text = apply(text, ENGLISH_SPECIFIC_APOSTROPHE);
  text = handlesNonbreakingPrefixes(text);
  text = pyStrip(text.replace(DEDUPLICATE_SPACE, " "));
  text = text.replace(TRAILING_DOT_APOSTROPHE, " . ' ");
  // restore_multidots
  text = text.replace(/(?:DOT)+MULTI/g, (m: string) => ".".repeat(Math.floor((m.length - 5) / 3)));
  return pySplit(text);
}

// --- MosesDetokenizer (lang="en") ------------------------------------------------------------

const UNESCAPE: Sub[] = [
  [/&bar;/g, "|"],
  [/&#124;/g, "|"],
  [/&lt;/g, "<"],
  [/&gt;/g, ">"],
  [/&bra;/g, "["],
  [/&ket;/g, "]"],
  [/&quot;/g, '"'],
  [/&apos;/g, "'"],
  [/&#91;/g, "["],
  [/&#93;/g, "]"],
  [/&amp;/g, "&"],
];
const IS_CURRENCY_SYMBOL = new RegExp(`^[${body(t.detokIsSc)}([{¿¡]+$`, "u");
const IS_PUNCT = /^[,.?!:;\\%}\])]+$/;
const IS_ENGLISH_CONTRACTION = new RegExp(`^['][${body(t.detokIsAlpha)}]`, "u");
const IS_OPEN_QUOTE = /^['"„“`]+$/u;
const isCjk = (ch: string) => {
  const cp = ch.codePointAt(0)!;
  for (const [a, b] of t.cjk) if (cp <= b) return cp >= a;
  return false;
};
const lastChar = (s: string) => {
  const chars = Array.from(s);
  return chars[chars.length - 1];
};

export function mosesDetokenize(tokensIn: string[]): string {
  let text = ` ${tokensIn.join(" ")} `;
  text = text.replace(/ @-@ /g, "-");
  text = apply(text, UNESCAPE);
  const quoteCounts = new Map<string, number>([["'", 0], ['"', 0], ["``", 0], ["`", 0], ["''", 0]]);
  let prependSpace = " ";
  let out = "";
  const tokens = pySplit(text);
  tokens.forEach((token, i) => {
    if (isCjk(firstChar(token))) {
      out += i > 0 && isCjk(lastChar(tokens[i - 1])) ? token : prependSpace + token;
      prependSpace = " ";
    } else if (IS_CURRENCY_SYMBOL.test(token)) {
      out += prependSpace + token;
      prependSpace = "";
    } else if (IS_PUNCT.test(token)) {
      out += token;
      prependSpace = " ";
    } else if (i > 0 && IS_ENGLISH_CONTRACTION.test(token)) {
      out += token;
      prependSpace = " ";
    } else if (IS_OPEN_QUOTE.test(token)) {
      const quo = /^[„“”]+$/u.test(token) ? '"' : token;
      const count = quoteCounts.get(quo) ?? 0;
      if (count % 2 === 0) {
        if (token === "'" && i > 0 && /s$/.test(tokens[i - 1])) {
          out += token;
          prependSpace = " ";
        } else {
          out += prependSpace + token;
          prependSpace = "";
          quoteCounts.set(quo, count + 1);
        }
      } else {
        out += token;
        prependSpace = " ";
        quoteCounts.set(quo, count + 1);
      }
    } else {
      out += prependSpace + token;
      prependSpace = " ";
    }
  });
  return pyStrip(out.replace(/ {2,}/g, " "));
}
