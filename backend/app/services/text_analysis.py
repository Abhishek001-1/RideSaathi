"""Deterministic text analysis that never needs a network call.

- Language detection by script, plus romanised-Hindi (Hinglish) heuristics.
- Amount extraction for fare confirmation ("Driver said ₹250. Correct?").
- Number preservation check between source and translation.
- Safe-word and "stop here" detection.
"""

from __future__ import annotations

import re
import unicodedata

from app.data.languages import LANGUAGES
from app.data.phrasebook import STOP_TRIGGERS

# Indic digit blocks → ASCII digits.
_DIGIT_ZEROS = (
    0x0966,  # Devanagari
    0x09E6,  # Bengali
    0x0A66,  # Gurmukhi
    0x0AE6,  # Gujarati
    0x0B66,  # Odia
    0x0BE6,  # Tamil
    0x0C66,  # Telugu
    0x0CE6,  # Kannada
    0x0D66,  # Malayalam
    0x0660,  # Arabic-Indic
    0x06F0,  # Extended Arabic-Indic (Urdu)
)
_DIGIT_MAP = {zero + i: str(i) for zero in _DIGIT_ZEROS for i in range(10)}

# Hindi and Marathi share Devanagari. These everyday Marathi words are not Hindi,
# so they tell the two apart when there is no other hint.
_MARATHI_MARKERS = frozenset(
    "आहे आहेत नाही नाहीं मला तुम्ही आम्ही इथे इथं तिथे थांबा थांबवा जायचे जायचंय जायचं "
    "किती कुठे कुठं काय सांगा हळू पुढे डावीकडे उजवीकडे झाले झालं भाऊ".split()
)

# Common romanised-Hindi words, used to tell Hinglish from English.
_HINGLISH_MARKERS = frozenset(
    "mujhe mujhko hai hain jaana jana karna karo kijiye bhaiya bhai ke ki ka paas "
    "kitna kitne rukiye ruko chalo chaliye yahan yahin wahan nahi nahin haan theek "
    "thik accha acha jaldi dheere aap hum mera meri kahan kyun kya".split()
)

_CURRENCY_WORDS = (
    "₹|rs\\.?|inr|rupees?|rupaye|rupay|रुपये|रुपए|रुपया|ರೂಪಾಯಿ|ரூபாய்|రూపాయలు|రూపాయి|টাকা"
    "|રૂપિયા|രൂപ|ਰੁਪਏ|ਰੁਪਈਏ|ଟଙ୍କା|روپے|روپیہ|روپئے"
)
_AMOUNT_BEFORE = re.compile(rf"(?:{_CURRENCY_WORDS})\s*([0-9][0-9,]*(?:\.[0-9]+)?)", re.IGNORECASE)
_AMOUNT_AFTER = re.compile(rf"([0-9][0-9,]*(?:\.[0-9]+)?)\s*(?:{_CURRENCY_WORDS})", re.IGNORECASE)
_NUMBER = re.compile(r"[0-9]+(?:[.,][0-9]+)?")


def normalize_digits(text: str) -> str:
    return text.translate(_DIGIT_MAP)


def normalize_for_match(text: str) -> str:
    """Lowercase, NFC, strip punctuation and collapse whitespace."""
    text = unicodedata.normalize("NFC", normalize_digits(text)).lower()
    # Keep letters, combining marks (Indic vowel signs) and digits; drop punctuation.
    text = "".join(
        ch if unicodedata.category(ch)[0] in "LMN" or ch.isspace() else " " for ch in text
    )
    return " ".join(text.split())


def script_counts(text: str) -> dict[str, int]:
    """Letters per script, keyed by language code (Devanagari, shared by Hindi and Marathi, as "hi")."""
    counts: dict[str, int] = {}
    for ch in text:
        cp = ord(ch)
        if ch.isascii():
            if ch.isalpha():
                counts["en"] = counts.get("en", 0) + 1
            continue
        for lang in LANGUAGES.values():
            if lang.script_range and lang.script_range[0] <= cp <= lang.script_range[1]:
                counts[lang.code] = counts.get(lang.code, 0) + 1
                break
    return counts


_DEVANAGARI = ("hi", "mr")


def _script_key(lang: str) -> str:
    """script_counts files all Devanagari letters under Hindi."""
    return "hi" if lang in _DEVANAGARI else lang


def shares_script(lang_a: str, lang_b: str) -> bool:
    """Hindi and Marathi are both written in Devanagari, so the script can't tell them apart."""
    return lang_a == lang_b or (lang_a in _DEVANAGARI and lang_b in _DEVANAGARI)


# Overlap needs at least this many letters from each script, and the quieter
# voice must be at least this share of the two.
_OVERLAP_MIN_LETTERS = 3
_OVERLAP_MIN_SHARE = 0.2


def split_overlap(text: str, lang_a: str, lang_b: str) -> tuple[str | None, str]:
    """Detect both people talking at once: one transcript in both of their scripts.

    Returns (language of the clearer voice, the transcript with only that voice's
    words), or (None, text) when it is not an overlap. Mixing English (Latin) with
    one Indian script is ordinary code-mixed speech and never counts, so this only
    applies when both people use different non-Latin scripts.
    """
    if "en" in (lang_a, lang_b) or shares_script(lang_a, lang_b):
        return None, text
    counts = script_counts(text)
    a, b = counts.get(_script_key(lang_a), 0), counts.get(_script_key(lang_b), 0)
    if min(a, b) < _OVERLAP_MIN_LETTERS or min(a, b) / (a + b) < _OVERLAP_MIN_SHARE:
        return None, text
    clearer, quieter = (lang_a, lang_b) if a >= b else (lang_b, lang_a)
    kept = [w for w in text.split() if not script_counts(w).get(_script_key(quieter))]
    return clearer, " ".join(kept).strip()


def _hindi_or_marathi(text: str, hint: str | None) -> str:
    words = normalize_for_match(text).split()
    if any(w in _MARATHI_MARKERS for w in words):
        return "mr"
    return hint if hint in _DEVANAGARI else "hi"


def detect_language(text: str, hint: str | None = None) -> tuple[str | None, float]:
    """Return (language code, confidence) for a sentence.

    Code-mixed sentences are attributed to the dominant Indic script, because
    English place names and numbers are expected inside any language. Devanagari is
    Hindi unless Marathi words appear or the hint says Marathi.
    """
    counts = script_counts(text)
    if not counts:
        return hint, 0.0

    indic = {k: v for k, v in counts.items() if k != "en"}
    if indic:
        code, n = max(indic.items(), key=lambda kv: kv[1])
        confidence = round(min(1.0, 0.6 + 0.4 * n / max(1, sum(indic.values()))), 2)
        if code in _DEVANAGARI:
            return _hindi_or_marathi(text, hint), confidence
        return code, confidence

    # Latin only: English or romanised Hindi?
    words = normalize_for_match(text).split()
    if not words:
        return hint, 0.0
    hinglish = sum(1 for w in words if w in _HINGLISH_MARKERS)
    if hinglish / len(words) >= 0.2 or hinglish >= 2:
        return "hi", 0.7
    return "en", 0.8


def extract_amounts(text: str) -> list[float]:
    """Extract rupee amounts. Bare numbers count only when a currency word is near."""
    text = normalize_digits(text)
    found: list[float] = []
    for pattern in (_AMOUNT_BEFORE, _AMOUNT_AFTER):
        for match in pattern.finditer(text):
            try:
                value = float(match.group(1).replace(",", ""))
            except ValueError:
                continue
            if value not in found:
                found.append(value)
    return found


def extract_numbers(text: str) -> list[str]:
    return [n.replace(",", "") for n in _NUMBER.findall(normalize_digits(text))]


def numbers_preserved(source: str, translation: str) -> bool:
    """Every number in the source must survive translation unchanged."""
    target_numbers = set(extract_numbers(translation))
    return all(n in target_numbers for n in extract_numbers(source))


def contains_safe_word(text: str, safe_word: str | None) -> bool:
    """The safe word's words, next to each other and in order, anywhere in the text.

    Case and punctuation don't matter ("Blue, umbrella!" matches), but the words must be
    adjacent: "the blue car has an umbrella" must not phone someone's parents.
    """
    if not safe_word or not safe_word.strip():
        return False
    haystack = normalize_for_match(text).split()
    needle = normalize_for_match(safe_word).split()
    if not needle:
        return False
    n = len(needle)
    return any(haystack[i : i + n] == needle for i in range(len(haystack) - n + 1))


def _letters(text: str) -> int:
    return len(normalize_for_match(text).replace(" ", ""))


def usable_variant(variant: str, safe_word: str) -> bool:
    """Is a recorded transcript of the safe word safe to match on?

    Speech recognition sometimes catches only part of it ("umbrella" for "blue umbrella").
    Such a fragment would fire on ordinary speech, so it is ignored: a variant must not be
    just some of the safe word's own words, and must be about as long as the safe word.
    """
    words = normalize_for_match(variant).split()
    if not words:
        return False
    if set(words) <= set(normalize_for_match(safe_word).split()):
        return False
    return _letters(variant) >= max(6, 0.75 * _letters(safe_word))


def contains_any_safe_word(text: str, safe_word: str | None, variants: list[str] | None = None) -> bool:
    if not safe_word:
        return False
    return contains_safe_word(text, safe_word) or any(
        contains_safe_word(text, v) for v in (variants or []) if usable_variant(v, safe_word)
    )


def is_stop_request(text: str) -> bool:
    norm = normalize_for_match(text)
    return any(normalize_for_match(trigger) in norm for trigger in STOP_TRIGGERS)


def latin_place_names(text: str) -> list[str]:
    """Capitalised Latin-script word runs (e.g. "MG Road", "Forum Mall").

    Used to check that landmarks were kept exactly as spoken.
    """
    places = []
    for match in re.finditer(r"\b(?:[A-Z][\w'-]*)(?:\s+[A-Z][\w'-]*)*", text):
        run = match.group(0)
        before = text[: match.start()].rstrip()
        at_sentence_start = not before or before[-1] in ".!?।,"
        # A single capitalised word at a sentence start is just grammar.
        if at_sentence_start and " " not in run:
            continue
        if len(run) > 1 and run.lower() not in {"i", "please", "the"}:
            places.append(run)
    return places
