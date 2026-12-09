"""Writes the tables and test vectors for frontend/src/offline/moses.ts, the TypeScript port
of the three sacremoses steps IndicTransToolkit uses for English:

    MosesPunctNormalizer().normalize(text)
    MosesTokenizer(lang="en").tokenize(text, escape=False)
    MosesDetokenizer(lang="en").detokenize(tokens)

    python gen_moses_vectors.py

Tables (frontend/src/offline/mosesTables.json): the Perl Unicode property classes sacremoses
builds its regexes from, as code point ranges, plus the English non-breaking prefixes.
Vectors (frontend/src/offline/__fixtures__/moses.json): phrasebook English, hand-picked
cases for every rule, and seeded random strings built from tricky fragments.
"""

from __future__ import annotations

import json
import random
import sys
from pathlib import Path

import sacremoses
from sacremoses import MosesDetokenizer, MosesPunctNormalizer, MosesTokenizer
from sacremoses.util import _CJKChars_ranges

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))
OFFLINE = ROOT / "frontend" / "src" / "offline"


def ranges(chars: str) -> list[list[int]]:
    cps = sorted({ord(c) for c in chars})
    out: list[list[int]] = []
    for cp in cps:
        if out and out[-1][1] == cp - 1:
            out[-1][1] = cp
        else:
            out.append([cp, cp])
    return out


def tables() -> dict:
    tok, detok = MosesTokenizer(lang="en"), MosesDetokenizer(lang="en")
    return {
        "sacremoses": sacremoses.__version__,
        "tokIsN": ranges(tok.IsN),
        "tokIsAlnum": ranges(tok.IsAlnum),
        "tokIsAlpha": ranges(tok.IsAlpha),
        "tokIsSc": ranges(tok.IsSc),
        "tokIsSo": ranges(tok.IsSo),
        "tokIsLower": ranges(tok.IsLower),
        "detokIsAlpha": ranges(detok.IsAlpha),
        "detokIsSc": ranges(detok.IsSc),
        "cjk": [list(r) for r in _CJKChars_ranges],
        "nonbreakingPrefixes": tok.NONBREAKING_PREFIXES,
        "numericOnlyPrefixes": tok.NUMERIC_ONLY_PREFIXES,
    }


HAND = [
    "Please stop here.", "Stop here, please!", "How much? 250 rupees.", "I'll pay ₹250, OK?",
    "Don't go there; it's closed.", "We're late, aren't we?", "I've got it. You'd better hurry.",
    "The driver's car is at Gate No. 5.", "Mr. Sharma and Dr. Rao live on St. Mark's Rd.",
    "Meet at 9:30 a.m. near the U.S. consulate.", "It costs $5,300.50 (approx.) or 5.3k...",
    "Wait...what?! Really??", "He said \"go left\" and then 'right'.", "``Quoted'' text with `ticks'",
    "“Smart quotes” – en dash — em dash… ‘single’ ’tis", "foo-bar and/or x/y -- double dashes",
    "Email me at a.b@example.com or visit https://ridesaathi.in/help.",
    "#ride @driver 50% off & more | pipes < > [ ] { }", "cannot gonna gotta wanna lemme gimme d'ye more'n",
    "'Tis true, 'twas so.", "The boys' bags. James' car. 1990's music.", "It's 3 o'clock.",
    "e.g. this, i.e. that, etc. and so on.", "No. 5 is next. No. it is not.", "Pages 5-10 are torn.",
    "A.B.C. Ltd. is here.", "Ends with a quote.'", "Ends with dot and bracket.)", "Trailing period .",
    "  Extra   spaces\there  ", "Tab\tand\nnewline", "nº 5 at 20 ºC, 5 cm ? !",
    "3 000 people ; «quoted» and  « spaced » ", "( spaced ) parens ( ok ) .",
    "100 % sure : yes ; no", "‚low quote‚ and ´accent´´", "It's 9.30, not 9,30.", "I'm at <ID1>, near <ID2>.",
    "Go to Koramangala Forum Mall", "Turn left at the signal", "UPPER CASE TEXT. Next.", "a.b.c",
    "Hmm... ok.... fine..", "Is it ₹50 or Rs. 50?", "Call 98765-43210 now!", "1,000,000 and 1.000,5",
    "O'Brien's dog", "rock 'n' roll", "'quoted at start' then", "\"Start quote", "end quote\"",
    "ellipsis… unicode", "ﬁ ligature and ½ fraction ² super", "CJK 中文 mixed 한국어 text",
    "Ünïcödé àccents café's menu.", "Done.\"", "He's here.'", "Mt. Everest vs. K2.",
]

FRAGMENTS = [
    "a", "Go", "it's", "don't", "I'm", "5", "300", "5,300", "9:30", "9.30", "₹", "$", "%", "&", "|",
    ".", "..", "...", ",", ";", ":", "?", "!", "'", '"', "`", "``", "''", "(", ")", "[", "]", "{", "}",
    "<", ">", "-", "--", "/", "@", "#", "Mr.", "No.", "e.g.", "U.S.", "Rd.", "…", "“", "”", "‘", "’",
    "–", "—", "«", "»", " ", " ", "  ", "\t", "cannot", "gonna", "'tis", "boys'", "s'", "x", "Q",
    "ab", "café", "हिंदी", "中", "²", "½", "<ID1>", "www.a.in", "a@b.co", "€", "°C",
]


def random_cases(n: int, seed: int = 7) -> list[str]:
    rng = random.Random(seed)
    out = []
    for _ in range(n):
        parts = [rng.choice(FRAGMENTS) for _ in range(rng.randint(1, 12))]
        out.append("".join(p if rng.random() < 0.3 else p + " " for p in parts))
    return out


def corpus() -> list[str]:
    from app.data import phrasebook

    english = [t["en"] for t in phrasebook.PHRASES.values() if "en" in t]
    if "en" in phrasebook.DESTINATION_TEMPLATE:
        english.append(phrasebook.DESTINATION_TEMPLATE["en"].format(place="Koramangala Forum Mall"))
    return english + HAND + random_cases(600)


def main() -> None:
    norm, tok, detok = MosesPunctNormalizer(), MosesTokenizer(lang="en"), MosesDetokenizer(lang="en")
    cases = []
    for text in corpus():
        normalized = norm.normalize(text)
        tokens = tok.tokenize(text, escape=False)
        tokens_of_normalized = tok.tokenize(normalized, escape=False)
        cases.append({
            "text": text,
            "normalized": normalized,
            "tokens": tokens,
            "tokensOfNormalized": tokens_of_normalized,
            # Detokenising the tokenizer's output, and the text split on single spaces (the
            # way IndicProcessor.postprocess feeds model output in).
            "detokTokens": detok.detokenize(tokens_of_normalized),
            "detokSplit": detok.detokenize(text.split(" ")),
        })
    (OFFLINE / "mosesTables.json").write_text(json.dumps(tables()) + "\n", encoding="utf-8")
    fixture = OFFLINE / "__fixtures__" / "moses.json"
    fixture.write_text(json.dumps({"sacremoses": sacremoses.__version__, "cases": cases}, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    print(f"sacremoses {sacremoses.__version__}: {len(cases)} cases -> {fixture}")


if __name__ == "__main__":
    main()
