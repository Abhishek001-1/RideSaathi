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
    0x06F0,  # Extended Arabic-Indic (Urdu, Sindhi, Kashmiri)
    0xABF0,  # Meetei Mayek
    0x1C50,  # Ol Chiki
)
_DIGIT_MAP = {zero + i: str(i) for zero in _DIGIT_ZEROS for i in range(10)}

# Several languages share a script. Words (and a few letters) only one of them uses
# tell them apart when there is no other hint. The script's first language in
# LANGUAGES (Hindi, Bengali, Urdu) is the default.
_MARKER_WORDS: dict[str, frozenset[str]] = {
    lang: frozenset(words.split())
    for lang, words in {
        "mr": "आहे आहेत नाही नाहीं मला तुम्ही आम्ही इथे इथं तिथे थांबा थांबवा जायचे जायचंय जायचं "
        "किती कुठे कुठं काय सांगा हळू पुढे डावीकडे उजवीकडे झाले झालं भाऊ",
        "ne": "छ छु छौ छन् छैन होइन कति मलाई तपाईं तपाईँ हामी यता उता रोक्नुहोस् जानुहोस् दाइ भयो",
        "kok": "आसा आसात नाका हांव हांगा हांगाच खंय कितें कितलें कित्याक म्हाका वच रावय भावा",
        "mai": "अछि छी अहाँ अहाँक कतय कतेक एतय एतहि ओतय जायब रोकू हमरा बाजू करू चलू",
        "sa": "अस्ति अहम् भवान् भवती भवतः अत्र अत्रैव तत्र कुत्र किम् कियत् गच्छतु तिष्ठतु वदतु करोतु भ्रातः धन्यवादः",
        "doi": "मिगी तुसें इत्थें उत्थें कुत्थें नेईं कैह् केह्",
        "brx": "आं नों नोंथां नोंथांनि बेयाव बेयावनो आदा नंगौ नङा बुङो खुलुमबाय",
        "as": "মই আপুনি আপোনাৰ ইয়াত ইয়াতে কিমান ৰখক",
    }.items()
}
_MARKER_LETTERS: dict[str, str] = {
    "as": "ৰৱ",  # Assamese ra and wa; Bengali has neither
    "sd": "ڄڃٻڀٽٿڏڌڊڳڱڻڦڇڙڪٺ",  # Sindhi-only letters
    "ks": "ٲٳۄێؠ",  # Kashmiri vowel letters
}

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


# Each script's languages, in LANGUAGES order (the first is the default).
_SCRIPT_GROUPS: dict[tuple[int, int], tuple[str, ...]] = {}
for _lang in LANGUAGES.values():
    if _lang.script_range:
        _SCRIPT_GROUPS[_lang.script_range] = (*_SCRIPT_GROUPS.get(_lang.script_range, ()), _lang.code)
_SCRIPT_KEY: dict[str, str] = {code: group[0] for group in _SCRIPT_GROUPS.values() for code in group}
_GROUP_OF: dict[str, tuple[str, ...]] = {code: group for group in _SCRIPT_GROUPS.values() for code in group}


def _script_key(lang: str) -> str:
    """script_counts files a shared script's letters under its first language (e.g. Devanagari as Hindi)."""
    return _SCRIPT_KEY.get(lang, lang)


def shares_script(lang_a: str, lang_b: str) -> bool:
    """Same script (e.g. Hindi and Marathi, both Devanagari): the letters can't tell them apart."""
    return lang_a == lang_b or _script_key(lang_a) == _script_key(lang_b)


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


def _within_script(text: str, default: str, hint: str | None) -> str:
    """Pick the language among those written in `default`'s script."""
    group = _GROUP_OF.get(default, (default,))
    if len(group) == 1:
        return default
    words = set(normalize_for_match(text).split())
    scores = {
        lang: sum(ch in _MARKER_LETTERS.get(lang, "") for ch in text) + 2 * len(words & _MARKER_WORDS.get(lang, frozenset()))
        for lang in group
    }
    best = max(scores.values())
    if best > 0:
        top = [lang for lang in group if scores[lang] == best]
        return hint if hint in top else top[0]
    return hint if hint in group else default


def detect_language(text: str, hint: str | None = None) -> tuple[str | None, float]:
    """Return (language code, confidence) for a sentence.

    Code-mixed sentences are attributed to the dominant Indic script, because
    English place names and numbers are expected inside any language. A shared script
    (Devanagari, Bengali, Perso-Arabic) is narrowed down by marker words and letters,
    then by the hint, else its first language.
    """
    counts = script_counts(text)
    if not counts:
        return hint, 0.0

    indic = {k: v for k, v in counts.items() if k != "en"}
    if indic:
        code, n = max(indic.items(), key=lambda kv: kv[1])
        confidence = round(min(1.0, 0.6 + 0.4 * n / max(1, sum(indic.values()))), 2)
        return _within_script(text, code, hint), confidence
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


# Words that turn "stop here" into "don't stop here". Only unambiguous ones: "na" (Hindi) and
# "না" (Bengali) after a verb usually mean "please" ("yahin roko na"), so they are not listed.
_NEGATIONS = frozenset(
    {
        "don", "dont", "not", "never", "mat", "nahi", "nahin", "nai",
        "मत", "नहीं", "नही", "ಬೇಡ", "ಬೇಡಿ", "வேண்டாம்", "వద్దు", "नको", "नका",
        "નહીં", "નહિ", "വേണ്ട", "ਨਹੀਂ", "ਮਤ", "ନାହିଁ", "مت", "نہیں",
    }
)
_NEGATION_WINDOW = 3  # words either side of the stop phrase


def is_stop_request(text: str) -> bool:
    """"Stop here" in any language, but not "don't stop here" / "yahan rokiye mat"."""
    norm = normalize_for_match(text)
    for trigger in STOP_TRIGGERS:
        needle = normalize_for_match(trigger)
        at = norm.find(needle)
        if at == -1:
            continue
        before = norm[:at].split()[-_NEGATION_WINDOW:]
        # The trigger may end mid-word ("yahan rok" in "yahan rokiye"): skip the rest of that word.
        after = norm[at + len(needle) :].split()
        if after and not norm[at + len(needle) : at + len(needle) + 1].isspace():
            after = after[1:]
        if not _NEGATIONS.intersection(before + after[:_NEGATION_WINDOW]):
            return True
    return False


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


# Invisible joiners models sometimes leave in Indic output; they show up as a dotted circle.
_STRAY_FORMAT = {"͏", "​", "⁠", "﻿"}


def clean_script(text: str) -> str:
    """Drop invisible joiners, and vowel signs or other combining marks with no letter to sit on."""
    import unicodedata

    out: list[str] = []
    for ch in text:
        if ch in _STRAY_FORMAT:
            continue
        if unicodedata.category(ch) in ("Mn", "Mc"):
            prev = out[-1] if out else ""
            if not prev or not (prev.isalpha() or unicodedata.category(prev) in ("Mn", "Mc") or prev in "‌‍"):
                continue
        out.append(ch)
    return "".join(out)


_DEVANAGARI = (0x0900, 0x097F)
# Brahmic scripts laid out like Devanagari in Unicode: the same letter sits at the same offset.
_PARALLEL_BLOCKS = {0x0980, 0x0A00, 0x0A80, 0x0B00, 0x0B80, 0x0C00, 0x0C80, 0x0D00}


def fix_stray_devanagari(text: str, script_range: tuple[int, int] | None) -> str:
    """Rewrite Devanagari letters left inside, say, a Gujarati sentence ("બિલાस्पुर") in that script.

    Models sometimes copy a word from the Hindi-script source. Only for scripts parallel to
    Devanagari, and only letters that exist in the target script; danda and digits stay.
    """
    import unicodedata

    if not script_range or script_range[0] not in _PARALLEL_BLOCKS:
        return text
    base = script_range[0]
    out = []
    for ch in text:
        cp = ord(ch)
        if _DEVANAGARI[0] <= cp <= _DEVANAGARI[1] and not (0x0964 <= cp <= 0x096F):
            mapped = chr(cp - _DEVANAGARI[0] + base)
            if unicodedata.name(mapped, ""):
                ch = mapped
        out.append(ch)
    return "".join(out)
