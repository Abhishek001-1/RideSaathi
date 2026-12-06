"""Optional server-side speech-to-text (Whisper-compatible endpoint).

Browser speech recognition is the default. This is the fallback for browsers
without it, and it auto-detects the spoken language, which helps tell the
passenger and driver apart.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass

import httpx

from app.core.config import Settings
from app.core.errors import FeatureUnavailableError, UpstreamError

logger = logging.getLogger(__name__)

# Whisper returns language names; map them to our codes.
_WHISPER_LANG = {
    "hindi": "hi", "english": "en", "kannada": "kn", "tamil": "ta", "telugu": "te", "bengali": "bn",
    "marathi": "mr", "gujarati": "gu", "malayalam": "ml", "punjabi": "pa", "panjabi": "pa",
    "odia": "or", "oriya": "or", "urdu": "ur",
    "hi": "hi", "en": "en", "kn": "kn", "ta": "ta", "te": "te", "bn": "bn",
    "mr": "mr", "gu": "gu", "ml": "ml", "pa": "pa", "or": "or", "ur": "ur",
}


@dataclass
class Transcript:
    text: str
    lang: str | None


async def transcribe(
    settings: Settings, audio: bytes, filename: str, content_type: str, lang_hint: str | None
) -> Transcript:
    if not settings.stt_enabled:
        raise FeatureUnavailableError("Speech-to-text key not set. Use a browser with built-in speech recognition (Chrome, Edge).")

    data = {"model": settings.stt_model, "response_format": "verbose_json"}
    if lang_hint:
        data["language"] = lang_hint
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                settings.stt_api_url,
                headers={"Authorization": f"Bearer {settings.stt_api_key}"},
                data=data,
                files={"file": (filename, audio, content_type)},
            )
    except httpx.HTTPError as exc:
        logger.warning("STT request failed: %s", type(exc).__name__)
        raise UpstreamError("Speech service unreachable.") from exc

    if response.status_code in (401, 403):
        raise FeatureUnavailableError("Speech-to-text key is invalid.")
    if response.status_code >= 400:
        logger.warning("STT error status=%s", response.status_code)
        raise UpstreamError("Speech service error.")

    payload = response.json()
    lang = _WHISPER_LANG.get(str(payload.get("language", "")).lower())
    return Transcript(text=str(payload.get("text", "")).strip(), lang=lang)
