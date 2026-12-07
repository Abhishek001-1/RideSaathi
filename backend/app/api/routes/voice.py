"""Neural voices: the setup guide's, and a plain one for the ride screen."""

import asyncio
from typing import Literal

from fastapi import APIRouter, Response
from pydantic import BaseModel, Field

from app.api.deps import AppSettings
from app.core.errors import FeatureUnavailableError
from app.services import voice

router = APIRouter(tags=["voice"])


class SpeakIn(BaseModel):
    # In the body, not the URL: lines can hold the passenger's name or number, and URLs end up in logs.
    text: str = Field(min_length=1, max_length=voice.MAX_CHARS)
    lang: str = Field(min_length=2, max_length=5)
    style: Literal["guide", "ride"] = "guide"
    gender: Literal["female", "male"] | None = None


@router.post("/voice", response_class=Response)
async def guide_voice(body: SpeakIn, settings: AppSettings) -> Response:
    if not settings.cloud_voice:
        raise FeatureUnavailableError("The guide's voice is switched off.", code="voice_off")
    try:
        audio = await asyncio.wait_for(voice.speak(body.text.strip(), body.lang, body.style, body.gender), settings.cloud_voice_timeout_seconds)
    except (voice.VoiceUnavailable, asyncio.TimeoutError) as exc:
        raise FeatureUnavailableError("The guide's voice isn't available right now.", code="voice_unavailable") from exc
    return Response(content=audio, media_type="audio/mpeg", headers={"Cache-Control": "private, max-age=86400"})
