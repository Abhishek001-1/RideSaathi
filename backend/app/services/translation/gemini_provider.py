"""Gemini-backed translator (Google AI Studio free tier works).

Uses the same prompt and output fields as the Claude provider, over Gemini's
REST API, so no extra SDK is needed.
"""

from __future__ import annotations

import json
import logging

import httpx

from app.core.config import Settings
from app.services.translation.anthropic_provider import SYSTEM_PROMPT, _build_user_message, parse_suggestions
from app.services.translation.base import TranslationRequest, TranslationResult

logger = logging.getLogger(__name__)

API_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

# Gemini's responseSchema is an OpenAPI subset (no additionalProperties).
RESPONSE_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "translation": {"type": "STRING"},
        "detected_language": {"type": "STRING", "enum": ["hi", "en", "kn", "ta", "te", "bn", "mr", "gu", "ml", "pa", "or", "ur", "as", "ne", "kok", "mai", "sa", "sd", "ks", "doi", "brx", "mni", "sat", "bho", "raj", "bgc", "hne", "mag", "awa", "bns", "gbm", "kfy", "tcy", "kfa", "kha", "grt", "lus", "trp", "bhb", "gon", "hoc", "unr", "kru", "xx"]},
        "confidence": {"type": "NUMBER"},
        "unclear": {"type": "BOOLEAN"},
        "landmarks": {"type": "ARRAY", "items": {"type": "STRING"}},
        "amounts": {"type": "ARRAY", "items": {"type": "NUMBER"}},
        "suggested_replies": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "passenger_text": {"type": "STRING"},
                    "driver_text": {"type": "STRING"},
                },
                "required": ["passenger_text", "driver_text"],
            },
        },
    },
    "required": [
        "translation",
        "detected_language",
        "confidence",
        "unclear",
        "landmarks",
        "amounts",
        "suggested_replies",
    ],
}


class GeminiProvider:
    name = "gemini"

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    @property
    def available(self) -> bool:
        return self._settings.gemini_enabled

    async def translate(self, request: TranslationRequest) -> TranslationResult | None:
        if not self.available:
            return None
        body = {
            "systemInstruction": {"parts": [{"text": SYSTEM_PROMPT}]},
            "contents": [{"role": "user", "parts": [{"text": _build_user_message(request)}]}],
            "generationConfig": {
                "temperature": 0.2,
                "responseMimeType": "application/json",
                "responseSchema": RESPONSE_SCHEMA,
            },
        }
        # Primary model first, then each comma-separated fallback (duplicates dropped).
        candidates = [self._settings.gemini_model, *self._settings.gemini_fallback_model.split(",")]
        models = [m for m in dict.fromkeys(c.strip() for c in candidates) if m]
        # Split the time budget so a slow first model still leaves time for a fallback.
        per_try = max(5.0, self._settings.translation_timeout_seconds / len(models))
        response: httpx.Response | None = None
        # The most telling failure so far: a retired model's 404 at the end of the
        # list must not hide that an earlier model was only busy or over quota.
        failed: httpx.Response | None = None
        async with httpx.AsyncClient(timeout=per_try) as client:
            for model in models:
                try:
                    reply = await client.post(
                        API_URL.format(model=model),
                        headers={"x-goog-api-key": self._settings.gemini_api_key.strip()},
                        json=body,
                    )
                except httpx.HTTPError as exc:
                    logger.warning("Gemini %s unreachable: %s", model, type(exc).__name__)
                    continue
                if reply.status_code < 400:
                    response = reply
                    break
                # Busy, over this model's free quota, or retired: try the next model.
                if reply.status_code in (404, 429, 500, 503):
                    logger.warning("Gemini %s unavailable status=%s", model, reply.status_code)
                    if failed is None or failed.status_code == 404:
                        failed = reply
                    continue
                response = reply  # Key or request problem: another model will not help.
                break

        response = response or failed
        if response is None:
            return self._failure(request, "No connection to translation service.")

        if response.status_code in (400, 401, 403) and "API_KEY" in response.text.upper():
            logger.error("Gemini rejected the API key")
            return self._failure(request, "Translation key is invalid.")
        if response.status_code == 429:
            logger.warning("Gemini rate limit hit")
            return self._failure(request, "Free translation limit reached. Try again later.")
        if response.status_code in (500, 503):
            return self._failure(request, "Translation is busy. Try again in a moment.")
        if response.status_code >= 400:
            logger.warning("Gemini API error status=%s body=%s", response.status_code, response.text[:300])
            return self._failure(request, "Translation service error.")

        try:
            payload = response.json()
            candidate = payload["candidates"][0]
            text = "".join(p.get("text", "") for p in candidate["content"]["parts"])
            data = json.loads(text)
        except (KeyError, IndexError, TypeError, ValueError):
            logger.warning("Gemini returned unreadable output")
            return self._failure(request, "This sentence could not be translated.")

        unclear = bool(data.get("unclear")) or not str(data.get("translation", "")).strip()
        return TranslationResult(
            translation=None if unclear else str(data["translation"]).strip(),
            source_lang=request.source_lang,
            target_lang=request.target_lang,
            provider=self.name,
            confidence=max(0.0, min(1.0, float(data.get("confidence", 0.0)))),
            detected_lang=data.get("detected_language"),
            unclear=unclear,
            landmarks=[str(x) for x in data.get("landmarks", [])],
            amounts=[float(x) for x in data.get("amounts", []) if isinstance(x, (int, float))],
            suggestions=[] if unclear else parse_suggestions(data.get("suggested_replies")),
        )

    def _failure(self, request: TranslationRequest, notice: str) -> TranslationResult:
        return TranslationResult(
            translation=None,
            source_lang=request.source_lang,
            target_lang=request.target_lang,
            provider=self.name,
            confidence=0.0,
            notice=notice,
        )
