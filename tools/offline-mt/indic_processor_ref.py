"""Pure-Python copy of IndicTransToolkit's IndicProcessor (Indic sources only).

The toolkit ships it as Cython (IndicTransToolkit/processor.pyx, MIT licence,
Copyright (c) Varun Gumma), which has no Windows wheels. This file keeps its logic
line for line so it can serve as the reference the TypeScript port in
frontend/src/offline/indicProcessor.ts is tested against. Differences, on purpose:

- Placeholder matches are numbered in sorted order instead of Python set order
  (set order is hash-randomised per run), so test vectors are reproducible. The
  restored text is the same either way.
- English (eng_Latn) uses sacremoses exactly as the toolkit does: MosesPunctNormalizer and
  MosesTokenizer(lang="en", escape=False) on the way in, MosesDetokenizer on the way out.
- The placeholder map is returned with the text instead of going through a queue.
- Script normalisation follows upstream indic-nlp-library, not the toolkit's fork, which
  turns "9:30" into "\\1ः30" (see "Script normalisation" below).

Dependencies: indic-nlp-library-itt (the fork the toolkit pins), `regex` and `sacremoses`.
"""

from __future__ import annotations

import regex as re
from indicnlp.normalize.indic_normalize import IndicNormalizerFactory
from indicnlp.tokenize import indic_detokenize, indic_tokenize
from indicnlp.transliterate.unicode_transliterate import UnicodeIndicTransliterator
from sacremoses import MosesDetokenizer, MosesPunctNormalizer, MosesTokenizer

_EN_TOK = MosesTokenizer(lang="en")
_EN_NORM = MosesPunctNormalizer()
_EN_DETOK = MosesDetokenizer(lang="en")

FLORES_TO_ISO = {
    "asm_Beng": "as", "awa_Deva": "hi", "ben_Beng": "bn", "bho_Deva": "hi", "brx_Deva": "hi",
    "doi_Deva": "hi", "eng_Latn": "en", "gom_Deva": "kK", "gon_Deva": "hi", "guj_Gujr": "gu",
    "hin_Deva": "hi", "hne_Deva": "hi", "kan_Knda": "kn", "kas_Arab": "ur", "kas_Deva": "hi",
    "kha_Latn": "en", "lus_Latn": "en", "mag_Deva": "hi", "mai_Deva": "hi", "mal_Mlym": "ml",
    "mar_Deva": "mr", "mni_Beng": "bn", "mni_Mtei": "hi", "npi_Deva": "ne", "ory_Orya": "or",
    "pan_Guru": "pa", "san_Deva": "hi", "sat_Olck": "or", "snd_Arab": "ur", "snd_Deva": "hi",
    "tam_Taml": "ta", "tel_Telu": "te", "urd_Arab": "ur", "unr_Deva": "hi",
}

_DIGITS = {
    "0": "\u09e6\u0ae6\u0ce6\u0966\u0660\uabf0\u0b66\u0a66\u1c50\u06f0",
    "1": "\u09e7\u0ae7\u0967\u0ce7\u06f1\uabf1\u0b67\u0a67\u1c51\u0c67",
    "2": "\u09e8\u0ae8\u0968\u0ce8\u06f2\uabf2\u0b68\u0a68\u1c52\u0c68",
    "3": "\u09e9\u0ae9\u0969\u0ce9\u06f3\uabf3\u0b69\u0a69\u1c53\u0c69",
    "4": "\u09ea\u0aea\u096a\u0cea\u06f4\uabf4\u0b6a\u0a6a\u1c54\u0c6a",
    "5": "\u09eb\u0aeb\u096b\u0ceb\u06f5\uabf5\u0b6b\u0a6b\u1c55\u0c6b",
    "6": "\u09ec\u0aec\u096c\u0cec\u06f6\uabf6\u0b6c\u0a6c\u1c56\u0c6c",
    "7": "\u09ed\u0aed\u096d\u0ced\u06f7\uabf7\u0b6d\u0a6d\u1c57\u0c6d",
    "8": "\u09ee\u0aee\u096e\u0cee\u06f8\uabf8\u0b6e\u0a6e\u1c58\u0c6e",
    "9": "\u09ef\u0aef\u096f\u0cef\u06f9\uabf9\u0b6f\u0a6f\u1c59\u0c6f",
}
DIGITS_TABLE = {ord(c): d for d, chars in _DIGITS.items() for c in chars}

_MULTISPACE = re.compile(r"[ ]{2,}")
_DIGIT_SPACE_PERCENT = re.compile(r"(\d) %")
_DOUBLE_QUOT_PUNC = re.compile(r"\"([,\.]+)")
# Several patterns below match U+00A0 (no-break space), written as \u00a0 so it stays visible.
_DIGIT_NBSP_DIGIT = re.compile("(\\d)\u00a0(\\d)")
_END_BRACKET_SPACE_PUNC = re.compile(r"\) ([\.!:?;,])")

URL_PATTERN = re.compile(
    r"\b(?<![\w/.])(?:(?:https?|ftp)://)?(?:(?:[\w-]+\.)+(?!\.))(?:[\w/\-?#&=%.]+)+(?!\.\w+)\b"
)
NUMERAL_PATTERN = re.compile(
    r"(~?\d+\.?\d*\s?%?\s?-?\s?~?\d+\.?\d*\s?%|~?\d+%|\d+[-\/.,:']\d+[-\/.,:'+]\d+(?:\.\d+)?|\d+[-\/.:'+]\d+(?:\.\d+)?)"
)
EMAIL_PATTERN = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}")
OTHER_PATTERN = re.compile(r"[A-Za-z0-9]*[#|@]\w+")

PUNC_REPLACEMENTS = [
    (re.compile(r"\r"), ""),
    (re.compile(r"\(\s*"), "("),
    (re.compile(r"\s*\)"), ")"),
    (re.compile(r"\s:\s?"), ":"),
    (re.compile(r"\s;\s?"), ";"),
    (re.compile(r"[`´‘‚’]"), "'"),
    (re.compile(r"[„“”«»]"), '"'),
    (re.compile(r"[–—]"), "-"),
    (re.compile(r"\.\.\."), "..."),
    (re.compile("\u00a0%"), "%"),
    (re.compile("nº\u00a0"), "nº "),
    (re.compile("\u00a0ºC"), " ºC"),
    (re.compile("\u00a0[?!;]"), lambda m: m.group(0).strip()),
    (re.compile(",\u00a0"), ", "),
]

# Kept exactly as in the toolkit, including the missing comma that joins two entries.
INDIC_FAILURE_CASES = [
    "آی ڈی ", "ꯑꯥꯏꯗꯤ", "आईडी", "आई . डी . ", "आई . डी .", "आई. डी. ", "आई. डी.",
    "आय. डी. ", "आय. डी.", "आय . डी . ",
    "आय . डी ." "आइ . डी . ",
    "आइ . डी .", "आइ. डी. ", "आइ. डी.", "ऐटि", "آئی ڈی ", "ᱟᱭᱰᱤ ᱾", "आयडी", "ऐडि", "आइडि", "ᱟᱭᱰᱤ",
]


def punc_norm(text: str) -> str:
    for pattern, repl in PUNC_REPLACEMENTS:
        text = pattern.sub(repl, text)
    text = _MULTISPACE.sub(" ", text)
    text = _END_BRACKET_SPACE_PUNC.sub(r")\1", text)
    text = _DIGIT_SPACE_PERCENT.sub(r"\1%", text)
    text = _DOUBLE_QUOT_PUNC.sub(r'\1"', text)
    text = _DIGIT_NBSP_DIGIT.sub(r"\1.\2", text)
    return text.strip()


def placeholder_keys(serial_no: int) -> list[str]:
    n = serial_no
    keys = [
        f"<ID{n}>", f"< ID{n} >", f"[ID{n}]", f"[ ID{n} ]", f"[ID {n}]", f"<ID{n}]", f"< ID{n}]", f"<ID{n} ]",
        f"<id{n}>", f"< id{n} >", f"[id{n}]", f"[ id{n} ]", f"[id {n}]", f"<id{n}]", f"< id{n}]", f"<id{n} ]",
    ]
    for case in INDIC_FAILURE_CASES:
        keys += [
            f"<{case}{n}>", f"< {case}{n} >", f"< {case} {n} >", f"<{case} {n}]", f"< {case} {n} ]",
            f"[{case}{n}]", f"[{case} {n}]", f"[ {case}{n} ]", f"[ {case} {n} ]", f"{case} {n}", f"{case}{n}",
        ]
    return keys


def wrap_with_placeholders(text: str) -> tuple[str, dict[str, str]]:
    serial_no = 1
    entity_map: dict[str, str] = {}
    for pattern in (EMAIL_PATTERN, URL_PATTERN, NUMERAL_PATTERN, OTHER_PATTERN):
        for match in sorted(set(pattern.findall(text))):
            if pattern is URL_PATTERN and len(match.replace(".", "")) < 4:
                continue
            if pattern is NUMERAL_PATTERN and len(match.replace(" ", "").replace(".", "").replace(":", "")) < 4:
                continue
            for key in placeholder_keys(serial_no):
                entity_map[key] = match
            text = text.replace(match, f"<ID{serial_no}>")
            serial_no += 1
    text = re.sub(r"\s+", " ", text).replace(">/", ">").replace("]/", "]")
    return text, entity_map


# --- Script normalisation -----------------------------------------------------------
# The toolkit pins indic-nlp-library-itt, a fork whose Brahmic normalisers carry two
# escaping bugs: NUKTA is the 6-character text "़" instead of the nukta sign, and
# the visarga regex r"([\\u0900-\\u097f]):" matches ASCII (digits, A-Z) before a colon
# and replaces it with the text "\1" + visarga, so "9:30" reaches the model as "\1ः30".
# IndicTrans2 was trained with upstream indic-nlp-library, which does neither; this file
# follows upstream (checked against indic-nlp-library 0.92, see README). The Urdu
# normaliser (urd/kas/snd) is the fork's vendored urduhack, which matches urduhack.


def _base_normalize(text: str) -> str:
    """indicnlp BaseNormalizer.normalize with default options."""
    for ch in ("\ufeff", "\ufffe", "\u2060", "\u00ad"):
        text = text.replace(ch, "")
    text = text.replace("\u200b", " ").replace("\u00a0", " ")
    text = text.replace("\u200c", "").replace("\u200d", "")
    # NormalizerI._normalize_punctuations
    text = text.replace("\ufeff", "")
    for a, b in (("„", '"'), ("“", '"'), ("”", '"'), ("–", "-"), ("—", " - "), ("´", "'"), ("‘", "'"),
                 ("‚", "'"), ("’", "'"), ("''", '"'), ("´´", '"'), ("…", "...")):
        text = text.replace(a, b)
    return text


def _replace_all(text: str, pairs) -> str:
    for a, b in pairs:
        text = text.replace(a, b)
    return text


def _visarga(text: str, block_start: int) -> str:
    lo, hi = chr(block_start), chr(block_start + 0x7F)
    return re.sub(f"([{lo}-{hi}]):", lambda m: m.group(1) + chr(block_start + 0x03), text)


DEVA_NUKTA, GURU_NUKTA, ORYA_NUKTA, BENG_NUKTA = "़", "਼", "଼", "়"


def _devanagari(text: str) -> str:
    text = _base_normalize(text).replace("ॲ", "ए")
    text = _replace_all(text, [
        ("ऩ", "न" + DEVA_NUKTA), ("ऱ", "र" + DEVA_NUKTA), ("ऴ", "ळ" + DEVA_NUKTA),
        ("क़", "क" + DEVA_NUKTA), ("ख़", "ख" + DEVA_NUKTA), ("ग़", "ग" + DEVA_NUKTA),
        ("ज़", "ज" + DEVA_NUKTA), ("ड़", "ड" + DEVA_NUKTA), ("ढ़", "ढ" + DEVA_NUKTA),
        ("फ़", "फ" + DEVA_NUKTA), ("य़", "य" + DEVA_NUKTA),
    ])
    return _visarga(text.replace("|", "।"), 0x0900)


def _gurmukhi(text: str) -> str:
    text = _replace_all(text, [
        ("ਅਾ", "ਆ"), ("ੲਿ", "ਇ"), ("ੲੀ", "ਈ"),
        ("ੳੁ", "ਉ"), ("ੳੂ", "ਊ"), ("ੲੇ", "ਏ"),
        ("ਅੈ", "ਐ"), ("ੳੋ", "ਓ"), ("ਅੌ", "ਔ"),
    ])
    text = _base_normalize(text)
    text = _replace_all(text, [
        ("ਲ਼", "ਲ" + GURU_NUKTA), ("ਸ਼", "ਸ" + GURU_NUKTA), ("ਖ਼", "ਖ" + GURU_NUKTA),
        ("ਗ਼", "ਗ" + GURU_NUKTA), ("ਜ਼", "ਜ" + GURU_NUKTA), ("ਫ਼", "ਫ" + GURU_NUKTA),
        ("੤", "।"), ("੥", "॥"), ("|", "।"),
    ])
    return _visarga(text, 0x0A00)


def _gujarati(text: str) -> str:
    text = _replace_all(_base_normalize(text), [("૤", "।"), ("૥", "॥")])
    return _visarga(text, 0x0A80)


def _oriya(text: str) -> str:
    text = _replace_all(_base_normalize(text), [
        ("ଅା", "ଆ"), ("ଏୗ", "ଐ"), ("ଓୗ", "ଔ"),
        ("ଡ଼", "ଡ" + ORYA_NUKTA), ("ଢ଼", "ଢ" + ORYA_NUKTA),
        ("୤", "।"), ("୥", "॥"), ("୼", "।"), ("ଵ", "ବ"),
        ("ୈ", "୘"), ("ୋ", "ୋ"), ("ୌ", "ୌ"),
    ])
    return _visarga(text, 0x0B00)


def _bengali(text: str) -> str:
    text = _replace_all(_base_normalize(text), [
        ("ড়", "ড" + BENG_NUKTA), ("ঢ়", "ঢ" + BENG_NUKTA), ("য়", "য" + BENG_NUKTA),
        ("৤", "।"), ("৥", "॥"), ("|", "।"), ("৷", "।"),
        ("ো", "ো"), ("ৌ", "ৌ"),
    ])
    return _visarga(text, 0x0980)


def _tamil(text: str) -> str:
    text = _replace_all(_base_normalize(text), [
        ("௤", "।"), ("௥", "॥"),
        ("ஔ", "ஔ"), ("ொ", "ொ"), ("ோ", "ோ"), ("ௌ", "ௌ"),
    ])
    return _visarga(text, 0x0B80)


def _telugu(text: str) -> str:
    text = _replace_all(_base_normalize(text), [("౤", "।"), ("౥", "॥"), ("ై", "ై")])
    return _visarga(text, 0x0C00)


def _kannada(text: str) -> str:
    text = _replace_all(_base_normalize(text), [
        ("೤", "।"), ("೥", "॥"),
        ("ೀ", "ೀ"), ("ೇ", "ೇ"), ("ೈ", "ೈ"),
        ("ೊ", "ೊ"), ("ೋ", "ೋ"),
    ])
    return _visarga(text, 0x0C80)


def _malayalam(text: str) -> str:
    text = _replace_all(text, [  # old chillu encoding (before the base step drops ZWJ)
        ("ണ്\u200d", "ൺ"), ("ന്\u200d", "ൻ"), ("ര്\u200d", "ർ"),
        ("ല്\u200d", "ൽ"), ("ള്\u200d", "ൾ"), ("ക്\u200d", "ൿ"),
    ])
    text = _replace_all(_base_normalize(text), [
        ("൤", "।"), ("൥", "॥"),
        ("ൊ", "ൊ"), ("ോ", "ോ"), ("ൌ", "ൌ"), ("ൗ", "ൌ"),
    ])
    return _visarga(text, 0x0D00)


def _urdu(text: str) -> str:
    return _urdu_normalizer.normalize(text)


_urdu_normalizer = IndicNormalizerFactory().get_normalizer("ur")

NORMALIZERS = {
    **dict.fromkeys(("hi", "mr", "sa", "kK", "ne", "sd"), _devanagari),
    "ur": _urdu, "pa": _gurmukhi, "gu": _gujarati, "bn": _bengali, "as": _bengali,
    "or": _oriya, "ml": _malayalam, "kn": _kannada, "ta": _tamil, "te": _telugu,
}


def _normalizer(iso: str):
    return NORMALIZERS.get(iso, _base_normalize)


def preprocess(sent: str, src_lang: str, tgt_lang: str | None, is_target: bool = False) -> tuple[str, dict[str, str]]:
    """Returns the model input ("src tgt text", or just the text when `is_target`) and the
    placeholder map for postprocess."""
    iso = FLORES_TO_ISO.get(src_lang, "hi")
    sent = punc_norm(sent)
    sent = sent.translate(DIGITS_TABLE)
    sent, entity_map = wrap_with_placeholders(sent)

    if iso == "en":
        joined = " ".join(_EN_TOK.tokenize(_EN_NORM.normalize(sent.strip()), escape=False))
        if is_target:
            return joined.strip(), entity_map
        return f"{src_lang} {tgt_lang} {joined.strip()}", entity_map

    transliterate = src_lang.split("_")[1] not in ("Arab", "Aran", "Olck", "Mtei", "Latn")
    normed = _normalizer(iso)(sent.strip())
    joined = " ".join(indic_tokenize.trivial_tokenize(normed, iso))
    if transliterate:
        joined = UnicodeIndicTransliterator.transliterate(joined, iso, "hi").replace(" ् ", "्")
    if is_target:
        return joined.strip(), entity_map
    return f"{src_lang} {tgt_lang} {joined.strip()}", entity_map


def postprocess(sent: str, lang: str, entity_map: dict[str, str]) -> str:
    lang_code, script_code = lang.split("_", 1)
    iso = FLORES_TO_ISO.get(lang, "hi")
    if script_code in ("Arab", "Aran"):
        sent = sent.replace(" ؟", "؟").replace(" ۔", "۔").replace(" ،", "،").replace("ٮ۪", "ؠ")
    if lang_code == "ory":
        sent = sent.replace("ଯ଼", "ୟ")
    for k, v in entity_map.items():
        sent = sent.replace(k, v)
    if lang == "eng_Latn":
        return _EN_DETOK.detokenize(sent.split(" "))
    xlated = UnicodeIndicTransliterator.transliterate(sent, "hi", iso)
    return indic_detokenize.trivial_detokenize(xlated, iso)
