"""Offline phrasebook translator.

Handles exact phrasebook sentences in any supported language and turns common
destination sentences ("Mujhe Forum Mall ke paas jaana hai", "Take me to MG
Road") into the "Please go near {place}" card. Anything else returns None so
the service can report "translation key not set" instead of guessing.
"""

from __future__ import annotations

import re

from app.data.phrasebook import DESTINATION_TEMPLATE, PHRASES
from app.services.text_analysis import normalize_for_match
from app.services.translation.base import TranslationRequest, TranslationResult

# Destination sentence patterns. Group "place" captures the landmark exactly
# as spoken. Ordered most specific first.
_DESTINATION_PATTERNS: list[re.Pattern[str]] = [
    re.compile(p, re.IGNORECASE)
    for p in [
        # Hinglish: "mujhe X ke paas jaana hai", "X chalo", "X jaana hai"
        r"^(?:bhaiya,?\s*)?(?:mujhe|hume|humein)?\s*(?P<place>.+?)\s+(?:ke\s+paas|ke\s+pass|tak)?\s*(?:jaana|jana|chalna|chaliye|chalo|le\s+chalo)(?:\s+hai)?[.!।]?$",
        # Devanagari: "मुझे X के पास जाना है"
        r"^(?:भैया,?\s*)?(?:मुझे|हमें)?\s*(?P<place>.+?)\s+(?:के\s+पास|तक)?\s*(?:जाना|चलना|चलिए|चलो)(?:\s+है)?[.!।]?$",
        # English
        r"^(?:please\s+)?(?:take\s+me\s+to|drop\s+me\s+(?:at|near)|go\s+to|i\s+want\s+to\s+go\s+to|i\s+need\s+to\s+go\s+to)\s+(?P<place>.+?)(?:\s+please)?[.!]?$",
        # Kannada: "X ಗೆ ಹೋಗಬೇಕು"
        r"^(?P<place>.+?)\s*(?:ಹತ್ತಿರ|ಗೆ|ಕ್ಕೆ)\s+ಹೋಗಬೇಕು[.!]?$",
        # Tamil: "X க்கு போகணும்"
        r"^(?P<place>.+?)\s*(?:க்கு|பக்கத்தில்)\s+(?:போகணும்|போக\s+வேண்டும்)[.!]?$",
        # Telugu: "X కి వెళ్ళాలి"
        r"^(?P<place>.+?)\s*(?:కి|కు|దగ్గరికి)\s+వెళ్ళాలి[.!]?$",
        # Bengali: "X যেতে চাই"
        r"^(?P<place>.+?)\s*(?:এ|তে|-এ)?\s+যেতে\s+(?:চাই|হবে)[.!।]?$",
        # Marathi: "मला X ला जायचं आहे"
        r"^(?:दादा,?\s*)?(?:मला)?\s*(?P<place>.+?)\s*(?:ला|जवळ|पर्यंत)\s+(?:जायचं|जायचे|जायचंय)(?:\s+आहे)?[.!।]?$",
        # Gujarati: "મારે X જવું છે"
        r"^(?:ભાઈ,?\s*)?(?:મારે)?\s*(?P<place>.+?)\s+(?:પાસે\s+|સુધી\s+)?જવું\s+છે[.!]?$",
        # Malayalam: "X-ലേക്ക് പോകണം"
        r"^(?P<place>.+?)\s*-?(?:ലേക്ക്|അടുത്തേക്ക്|വരെ)\s+പോകണം[.!]?$",
        # Punjabi: "ਮੈਂ X ਜਾਣਾ ਹੈ"
        r"^(?:ਪਾਜੀ,?\s*)?(?:ਮੈਂ|ਮੈਨੂੰ)?\s*(?P<place>.+?)\s+(?:ਕੋਲ\s+|ਤੱਕ\s+)?ਜਾਣਾ(?:\s+ਹੈ)?[.!।]?$",
        # Odia: "X କୁ ଯିବି"
        r"^(?:ମୁଁ\s+)?(?P<place>.+?)\s*(?:କୁ|ପାଖକୁ)\s+(?:ଯିବି|ଯିବାକୁ\s+ଅଛି)[.!।]?$",
        # Urdu: "مجھے X جانا ہے"
        r"^(?:بھائی،?\s*)?(?:مجھے)?\s*(?P<place>.+?)\s+(?:کے\s+پاس\s+|تک\s+)?(?:جانا|چلنا|چلیے)(?:\s+ہے)?[.!۔]?$",
    ]
]


def _build_phrase_index() -> dict[str, str]:
    index: dict[str, str] = {}
    for key, translations in PHRASES.items():
        for text in translations.values():
            index[normalize_for_match(text)] = key
    return index


class OfflineProvider:
    name = "offline"

    def __init__(self) -> None:
        self._index = _build_phrase_index()

    @property
    def available(self) -> bool:
        return True

    def lookup_phrase(self, text: str) -> str | None:
        return self._index.get(normalize_for_match(text))

    @staticmethod
    def extract_destination(text: str) -> str | None:
        cleaned = text.strip()
        for pattern in _DESTINATION_PATTERNS:
            match = pattern.match(cleaned)
            if match:
                place = match.group("place").strip(" ,.-")
                if place:
                    return place
        return None

    async def translate(self, request: TranslationRequest) -> TranslationResult | None:
        key = self.lookup_phrase(request.text)
        if key and request.target_lang in PHRASES[key]:
            return TranslationResult(
                translation=PHRASES[key][request.target_lang],
                source_lang=request.source_lang,
                target_lang=request.target_lang,
                provider=self.name,
                confidence=1.0,
            )

        if request.context == "destination":
            place = self.extract_destination(request.text)
            if place:
                return TranslationResult(
                    translation=DESTINATION_TEMPLATE[request.target_lang].format(place=place),
                    source_lang=request.source_lang,
                    target_lang=request.target_lang,
                    provider=self.name,
                    # The template is exact, but the place name is untranslated.
                    confidence=0.75,
                    landmarks=[place],
                )
        return None
