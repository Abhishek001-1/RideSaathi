"""Reply suggestions shown to the passenger after the driver speaks.

The AI translator proposes replies in the same call as the translation. This module
checks them, and supplies phrasebook replies when there are none (offline, no key,
demo ride), so the passenger always has something to tap.
"""

from __future__ import annotations

from app.data.phrasebook import PHRASES
from app.services import text_analysis as ta
from app.services.translation.base import ReplySuggestion

MAX_SUGGESTIONS = 3

# Question words per language (plus Hinglish), matched as whole words.
_QUESTION_WORDS: frozenset[str] = frozenset(
    ta.normalize_for_match(w)
    for w in (
        # English / Hinglish
        "what", "where", "why", "how", "when", "which", "who",
        "kya", "kahan", "kahaan", "kitna", "kitne", "kaun", "kyun", "kyon", "kaise", "kab",
        # Hindi
        "क्या", "कहाँ", "कहां", "कितना", "कितने", "कौन", "क्यों", "कैसे", "कब",
        # Kannada
        "ಏನು", "ಎಲ್ಲಿ", "ಯಾಕೆ", "ಎಷ್ಟು", "ಯಾರು", "ಹೇಗೆ", "ಯಾವಾಗ", "ಯಾವ",
        # Tamil
        "என்ன", "எங்கே", "ஏன்", "எவ்வளவு", "யார்", "எப்படி", "எப்போது",
        # Telugu
        "ఏమి", "ఏంటి", "ఎక్కడ", "ఎందుకు", "ఎంత", "ఎవరు", "ఎలా", "ఎప్పుడు",
        # Bengali
        "কি", "কী", "কোথায়", "কেন", "কত", "কে", "কিভাবে", "কখন",
        # Marathi ("का" is left out: in Hindi it is "of", not "why")
        "काय", "कुठे", "कुठं", "किती", "कोण", "कसं", "कसे", "केव्हा", "कधी",
        # Gujarati
        "શું", "ક્યાં", "કેમ", "કેટલું", "કેટલા", "કોણ", "કેવી", "ક્યારે",
        # Malayalam
        "എന്ത്", "എന്താ", "എവിടെ", "എന്തിന്", "എന്തിനാ", "എത്ര", "ആര്", "എങ്ങനെ", "എപ്പോൾ",
        # Punjabi
        "ਕੀ", "ਕਿੱਥੇ", "ਕਿਉਂ", "ਕਿੰਨਾ", "ਕਿੰਨੇ", "ਕੌਣ", "ਕਿਵੇਂ", "ਕਦੋਂ",
        # Odia
        "କଣ", "କ'ଣ", "କେଉଁଠି", "କାହିଁକି", "କେତେ", "କିଏ", "କେମିତି", "କେବେ",
        # Urdu
        "کیا", "کہاں", "کیوں", "کتنا", "کتنے", "کون", "کیسے", "کب",
    )
)


def looks_like_question(*texts: str | None) -> bool:
    for text in texts:
        if not text:
            continue
        if "?" in text or "？" in text:
            return True
        if any(word in _QUESTION_WORDS for word in ta.normalize_for_match(text).split()):
            return True
    return False


def clean(suggestions: list[ReplySuggestion]) -> list[dict]:
    """Drop empty or duplicate replies and any whose numbers changed in translation."""
    seen: set[str] = set()
    out: list[dict] = []
    for s in suggestions:
        p, d = s.passenger_text.strip(), s.driver_text.strip()
        if not p or not d or p.lower() in seen:
            continue
        # A reply must never say a different amount to the driver than the passenger read.
        if not ta.numbers_preserved(p, d):
            continue
        seen.add(p.lower())
        out.append({"key": None, "passenger_text": p, "driver_text": d})
        if len(out) == MAX_SUGGESTIONS:
            break
    return out


def fallback(
    original: str, translation: str | None, amounts: list[float], passenger_lang: str, driver_lang: str
) -> list[dict]:
    """Phrasebook replies chosen from what kind of thing the driver said."""
    if amounts:
        keys = ["yes_ok", "too_much", "repeat"]
    elif looks_like_question(original, translation):
        keys = ["yes_ok", "no", "repeat"]
    else:
        keys = ["yes_ok", "repeat"]
    return [
        {"key": k, "passenger_text": PHRASES[k][passenger_lang], "driver_text": PHRASES[k][driver_lang]}
        for k in keys
    ]


def for_driver_message(
    *,
    original: str,
    translation: str | None,
    amounts: list[float],
    passenger_lang: str,
    driver_lang: str,
    proposed: list[ReplySuggestion],
) -> list[dict]:
    if not translation:
        return []  # Unclear or untranslated: the bubble offers "Ask to repeat" instead.
    return clean(proposed) or fallback(original, translation, amounts, passenger_lang, driver_lang)
