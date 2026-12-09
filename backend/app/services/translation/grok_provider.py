"""Grok (xAI) or Groq translator over their OpenAI-compatible chat API.

One key setting serves both: an `xai-…` key talks to xAI's Grok, a `gsk_…` key
to Groq. Uses the same prompt and output fields as the Claude provider.
"""

from __future__ import annotations

import json
import logging

import httpx

from app.core.config import Settings
from app.services.translation.anthropic_provider import (
    OUTPUT_SCHEMA,
    SYSTEM_PROMPT,
    _build_user_message,
    parse_suggestions,
)
from app.services.translation.base import TranslationRequest, TranslationResult

logger = logging.getLogger(__name__)


class GrokProvider:
    name = "grok"

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    @property
    def available(self) -> bool:
        return self._settings.grok_enabled

    async def translate(self, request: TranslationRequest) -> TranslationResult | None:
        if not self.available:
            return None
        s = self._settings
        body: dict = {
            "model": s.grok_chat_model,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": _build_user_message(request)},
            ],
            "temperature": 0.2,
            "response_format": {
                "type": "json_schema",
                "json_schema": {"name": "translation", "schema": OUTPUT_SCHEMA, "strict": True},
            },
        }
        if s.grok_is_groq:
            body["reasoning_effort"] = "low"  # gpt-oss thinks first; keep it short for live talk.
        try:
            async with httpx.AsyncClient(timeout=s.translation_timeout_seconds) as client:
                response = await client.post(
                    f"{s.grok_chat_url}/chat/completions",
                    headers={"Authorization": f"Bearer {s.grok_api_key.strip()}"},
                    json=body,
                )
        except httpx.HTTPError as exc:
            logger.warning("Grok unreachable: %s", type(exc).__name__)
            return None  # Let the next provider (Gemini) try.

        if response.status_code in (401, 403):
            logger.error("Grok rejected the API key status=%s", response.status_code)
            return self._failure(request, "Translation key is invalid.")
        if response.status_code >= 400:
            # Busy, over quota or a wrong model name: let the next provider try.
            logger.warning("Grok API error status=%s body=%s", response.status_code, response.text[:300])
            return None

        try:
            text = response.json()["choices"][0]["message"]["content"]
            data = json.loads(text)
        except (KeyError, IndexError, TypeError, ValueError):
            logger.warning("Grok returned unreadable output")
            return None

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
