"""Stateless translation and speech-to-text."""

from typing import Annotated

from fastapi import APIRouter, File, Form, UploadFile

from app.api.deps import AppSettings, Translator
from app.core.errors import AppError
from app.schemas import LangCode, TranslateIn, TranslateOut
from app.services import stt
from app.services.translation import TranslationRequest

router = APIRouter(tags=["translate"])

_AUDIO_TYPES = ("audio/webm", "audio/ogg", "audio/wav", "audio/x-wav", "audio/mpeg", "audio/mp4", "audio/m4a")


@router.post("/translate", response_model=TranslateOut)
async def translate(body: TranslateIn, translator: Translator, settings: AppSettings) -> TranslateOut:
    result = await translator.translate(
        TranslationRequest(
            text=body.text,
            source_lang=body.source_lang,
            target_lang=body.target_lang,
            context=body.context,
            speaker=body.speaker,
            source_name=body.source_name,
            target_name=body.target_name,
        )
    )
    return TranslateOut(
        translation=result.translation,
        source_lang=result.source_lang,
        target_lang=result.target_lang,
        detected_lang=result.detected_lang,
        confidence=result.confidence,
        low_confidence=bool(result.translation) and result.confidence < settings.low_confidence_threshold,
        provider=result.provider,
        unclear=result.unclear,
        landmarks=result.landmarks,
        amounts=result.amounts,
        notice=result.notice,
    )


@router.post("/stt")
async def speech_to_text(
    settings: AppSettings,
    audio: Annotated[UploadFile, File()],
    lang: Annotated[LangCode | None, Form()] = None,
) -> dict:
    content_type = (audio.content_type or "").split(";")[0]
    if content_type not in _AUDIO_TYPES:
        raise AppError(f"Unsupported audio type: {content_type or 'unknown'}", code="bad_audio")
    data = await audio.read(settings.stt_max_upload_bytes + 1)
    if len(data) > settings.stt_max_upload_bytes:
        raise AppError("Audio clip is too long", code="audio_too_large")
    transcript = await stt.transcribe(settings, data, audio.filename or "clip.webm", content_type, lang)
    return {"text": transcript.text, "lang": transcript.lang}
