"""Translation orchestration: provider chain plus safety guards.

Order: offline phrasebook (exact, instant) → Claude → Grok → Gemini → Groq (free-form) → "key not set".
Into a regional (AI-only) language the AI goes first; the phrasebook then only offers
the closest official language's text, as a fallback when offline.
After translation, deterministic guards lower the confidence when numbers or
landmarks were changed, so the UI shows an amber border instead of trusting a
possibly wrong amount or place.
"""

from __future__ import annotations

from functools import lru_cache

from app.core.config import Settings, get_settings
from app.data.languages import LANGUAGES
from app.services import text_analysis as ta
from app.services.translation.anthropic_provider import AnthropicProvider
from app.services.translation.gemini_provider import GeminiProvider
from app.services.translation.grok_provider import GrokProvider
from app.services.translation.base import TranslationRequest, TranslationResult
from app.services.translation.offline_provider import OfflineProvider

KEY_NOT_SET_NOTICE = "Translation key not set. Quick phrases still work."


class TranslationService:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.offline = OfflineProvider()
        self.llm = AnthropicProvider(settings)
        self.grok = GrokProvider(settings)
        self.gemini = GeminiProvider(settings)

    @property
    def llm_available(self) -> bool:
        return self.llm.available or self.grok.available or self.gemini.available

    async def translate(self, request: TranslationRequest) -> TranslationResult:
        if request.source_lang not in LANGUAGES or request.target_lang not in LANGUAGES:
            raise ValueError("Unsupported language")

        detected, _ = ta.detect_language(request.text, hint=request.source_lang)

        same_language = request.source_lang == request.target_lang and request.source_name == request.target_name
        if same_language:
            result = TranslationResult(
                translation=request.text,
                source_lang=request.source_lang,
                target_lang=request.target_lang,
                provider="passthrough",
                confidence=1.0,
            )
        else:
            ai_only = LANGUAGES[request.target_lang].fallback is not None
            result = None if ai_only else await self.offline.translate(request)
            if result is None:
                result = await self.llm.translate(request) if self.llm.available else None
            # xAI's Grok goes before Gemini. Groq's open models get Kannada and other
            # regional numbers and places wrong too often, so a Groq key is only
            # the backup for when Gemini is busy or over its free limit.
            grok_first = self.grok.available and not self.settings.grok_is_groq
            if result is None and grok_first:
                result = await self.grok.translate(request)
            if result is None and self.gemini.available:
                result = await self.gemini.translate(request)
                if result is not None and result.translation is None and result.notice and self.grok.available:
                    result = await self.grok.translate(request) or result
            if result is None and self.grok.available and not grok_first:
                result = await self.grok.translate(request)
            if result is None and ai_only:
                result = await self.offline.translate(request)
            if result is None:
                result = TranslationResult(
                    translation=None,
                    source_lang=request.source_lang,
                    target_lang=request.target_lang,
                    provider="none",
                    confidence=0.0,
                    notice=KEY_NOT_SET_NOTICE,
                )

        result.detected_lang = result.detected_lang or detected
        self._apply_guards(request, result)
        return result

    def _apply_guards(self, request: TranslationRequest, result: TranslationResult) -> None:
        source_amounts = ta.extract_amounts(request.text)
        if result.translation:
            target_script = LANGUAGES[request.target_lang].script_range
            result.translation = ta.clean_script(ta.fix_stray_devanagari(result.translation, target_script)).strip()
            target_amounts = ta.extract_amounts(result.translation)
            merged = list(dict.fromkeys([*result.amounts, *source_amounts, *target_amounts]))
            result.amounts = merged

            # Never let a number silently change.
            if not ta.numbers_preserved(request.text, result.translation):
                result.confidence = min(result.confidence, 0.4)
                result.notice = result.notice or "A number may have changed. Please check."

            # Latin-script landmarks must survive in Latin or be listed by the model.
            if result.provider in (AnthropicProvider.name, GrokProvider.name, GeminiProvider.name):
                for place in ta.latin_place_names(request.text):
                    kept = place.lower() in result.translation.lower() or any(
                        place.lower() in lm.lower() for lm in result.landmarks
                    )
                    if not kept:
                        result.confidence = min(result.confidence, 0.55)
                        break
        else:
            result.amounts = list(dict.fromkeys([*result.amounts, *source_amounts]))

        result.confidence = round(result.confidence, 2)


@lru_cache
def get_translation_service() -> TranslationService:
    return TranslationService(get_settings())
