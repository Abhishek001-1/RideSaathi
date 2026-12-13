"""Ana's voice setup: understanding what the passenger says."""

from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.api.deps import AppSettings
from app.core.errors import FeatureUnavailableError
from app.services import guide_ai

router = APIRouter(tags=["guide"])


class UnderstandIn(BaseModel):
    # In the body, not the URL: answers hold names and phone numbers, and URLs end up in logs.
    text: str = Field(min_length=1, max_length=500)
    ask: Literal["passengerLang", "driverLang", "driverGuess", "field", "confirm", "next"]
    field: Literal["name", "phone", "contactName", "contactPhone", "safeWord"] | None = None
    question: str = Field(default="", max_length=500)
    lang: str = Field(default="en", min_length=2, max_length=5)


class UnderstandOut(BaseModel):
    intent: Literal["answer", "yes", "no", "command", "offtopic", "unclear"]
    command: str = ""
    # App field names: name, phone, contactName, contactPhone, safeWord, passengerLang, driverLang.
    values: dict[str, str] = {}
    reply: str = ""
    provider: str = ""


@router.post("/guide/understand", response_model=UnderstandOut)
async def understand(body: UnderstandIn, settings: AppSettings) -> UnderstandOut:
    try:
        result = await guide_ai.understand(body.text, body.ask, body.field, body.question, body.lang, settings)
    except guide_ai.GuideAIUnavailable as exc:
        raise FeatureUnavailableError("Ana can't understand free speech right now.", code="guide_ai_unavailable") from exc
    return UnderstandOut(intent=result.intent, command=result.command, values=result.values, reply=result.reply, provider=result.provider)
