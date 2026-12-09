"""Optional server-side speech-to-text.

Browser speech recognition is the default. The server is used for:
- browsers without it (Whisper-compatible endpoint, which auto-detects the spoken
  language and helps tell the passenger and driver apart), and
- regional languages no browser recognises (Chhattisgarhi, Bhojpuri…). Gemini listens to
  the clip and writes it down in that language, instead of the Hindi recogniser's guesses.
"""

from __future__ import annotations

import base64
import json
import logging
from dataclasses import dataclass

import httpx

from app.core.config import Settings
from app.core.errors import FeatureUnavailableError, UpstreamError
from app.data.languages import LANGUAGES

logger = logging.getLogger(__name__)

# Whisper returns language names; map them to our codes.
_WHISPER_LANG = {
    "hindi": "hi", "english": "en", "kannada": "kn", "tamil": "ta", "telugu": "te", "bengali": "bn",
    "marathi": "mr", "gujarati": "gu", "malayalam": "ml", "punjabi": "pa", "panjabi": "pa",
    "odia": "or", "oriya": "or", "urdu": "ur",
    "assamese": "as", "nepali": "ne", "sanskrit": "sa", "sindhi": "sd",
    "hi": "hi", "en": "en", "kn": "kn", "ta": "ta", "te": "te", "bn": "bn",
    "mr": "mr", "gu": "gu", "ml": "ml", "pa": "pa", "or": "or", "ur": "ur",
    "as": "as", "ne": "ne", "sa": "sa", "sd": "sd",
}


# Languages Whisper accepts as a hint. Others are sent their official fallback
# (Kumaoni → Hindi) or no hint at all, and Whisper detects the language itself.
_WHISPER_HINTS = frozenset("as bn en gu hi kn ml mr ne pa sa sd ta te ur".split())


def _whisper_hint(lang: str | None) -> str | None:
    if not lang or lang not in LANGUAGES:
        return None
    if lang in _WHISPER_HINTS:
        return lang
    fallback = LANGUAGES[lang].fallback
    return fallback if fallback in _WHISPER_HINTS else None


@dataclass
class Transcript:
    text: str
    lang: str | None


GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
# Formats Gemini reads. The app sends WAV; browsers' WebM is tried as-is.
_GEMINI_AUDIO = {"audio/wav": "audio/wav", "audio/x-wav": "audio/wav", "audio/mpeg": "audio/mp3",
                 "audio/ogg": "audio/ogg", "audio/webm": "audio/webm", "audio/mp4": "audio/aac", "audio/m4a": "audio/aac"}


def _regional(lang: str | None) -> bool:
    return bool(lang and lang in LANGUAGES and LANGUAGES[lang].fallback and lang != "xx")


def _gemini_prompt(lang: str) -> str:
    l = LANGUAGES[lang]
    official = LANGUAGES[l.fallback].name if l.fallback else "Hindi"
    return (
        "This is a short clip from inside an auto-rickshaw or cab in India. "
        f"The speaker is expected to speak {l.name} ({l.native}), a regional language close to {official}. "
        f"Write down exactly what is said, word for word, in {l.name} as its speakers write it "
        f"(the script of {l.native}). Keep {l.name} words and grammar as spoken: do not turn them into "
        f"{official}, and do not translate. Write place names as spoken, numbers as digits. "
        "If the clip is silent, only noise, or cannot be made out, return empty text. "
        'Set "language" to the ISO 639 code of what was actually spoken '
        f'("{lang}" if it was {l.name}).'
    )


async def _gemini_transcribe(settings: Settings, audio: bytes, content_type: str, lang: str) -> Transcript:
    body = {
        "contents": [{"role": "user", "parts": [
            {"inline_data": {"mime_type": _GEMINI_AUDIO.get(content_type, content_type),
                             "data": base64.b64encode(audio).decode("ascii")}},
            {"text": _gemini_prompt(lang)},
        ]}],
        "generationConfig": {
            "temperature": 0,
            "responseMimeType": "application/json",
            "responseSchema": {
                "type": "OBJECT",
                "properties": {"text": {"type": "STRING"}, "language": {"type": "STRING"}},
                "required": ["text", "language"],
            },
        },
    }
    candidates = [settings.gemini_model, *settings.gemini_fallback_model.split(",")]
    models = [m for m in dict.fromkeys(c.strip() for c in candidates) if m]
    response: httpx.Response | None = None
    failed: httpx.Response | None = None  # A retired model's 404 must not hide a 429.
    async with httpx.AsyncClient(timeout=20.0) as client:
        for model in models:
            try:
                reply = await client.post(
                    GEMINI_URL.format(model=model),
                    headers={"x-goog-api-key": settings.gemini_api_key.strip()},
                    json=body,
                )
            except httpx.HTTPError as exc:
                logger.warning("Gemini STT %s unreachable: %s", model, type(exc).__name__)
                continue
            if reply.status_code in (404, 429, 500, 503):  # retired, busy or over quota: next model
                logger.warning("Gemini STT %s unavailable status=%s", model, reply.status_code)
                if failed is None or failed.status_code == 404:
                    failed = reply
                continue
            response = reply
            break
    response = response or failed
    if response is None:
        raise UpstreamError("Speech service unreachable.")
    if response.status_code == 429:
        raise UpstreamError("Free speech limit reached. Try again later, or type.")
    if response.status_code >= 400:
        logger.warning("Gemini STT error status=%s body=%s", response.status_code, response.text[:300])
        raise UpstreamError("Speech service error.")
    try:
        parts = response.json()["candidates"][0]["content"]["parts"]
        data = json.loads("".join(p.get("text", "") for p in parts))
    except (KeyError, IndexError, TypeError, ValueError):
        logger.warning("Gemini STT returned unreadable output")
        return Transcript(text="", lang=lang)
    spoken = str(data.get("language", "")).strip().lower()
    return Transcript(text=str(data.get("text", "")).strip(), lang=spoken if spoken in LANGUAGES else lang)


async def transcribe(
    settings: Settings, audio: bytes, filename: str, content_type: str, lang_hint: str | None
) -> Transcript:
    # Regional languages: Gemini hears them as they are (Whisper would write Hindi).
    if _regional(lang_hint) and settings.gemini_enabled:
        return await _gemini_transcribe(settings, audio, content_type, lang_hint)  # type: ignore[arg-type]
    if not settings.stt_enabled:
        raise FeatureUnavailableError("Speech-to-text key not set. Use a browser with built-in speech recognition (Chrome, Edge).")

    data = {"model": settings.stt_model, "response_format": "verbose_json"}
    hint = _whisper_hint(lang_hint)
    if hint:
        data["language"] = hint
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
