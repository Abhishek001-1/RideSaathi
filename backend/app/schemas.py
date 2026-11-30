"""Request and response models for the HTTP API."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

LangCode = Literal["hi", "en", "kn", "ta", "te", "bn"]
Speaker = Literal["passenger", "driver"]
OutputMode = Literal["voice", "text"]


class ErrorBody(BaseModel):
    code: str
    message: str


# --- Meta --------------------------------------------------------------------


class LanguageOut(BaseModel):
    code: str
    name: str
    native: str
    speech_locale: str


class StatusOut(BaseModel):
    app: str
    version: str
    translation_provider: str
    llm_enabled: bool
    stt_enabled: bool
    notices: list[str]


class LocaleOut(BaseModel):
    city: str | None
    driver_lang: str | None
    distance_km: float | None


class QuickPhraseOut(BaseModel):
    key: str
    label: str
    text: str
    passenger_text: str


# --- Translation ---------------------------------------------------------------


class TranslateIn(BaseModel):
    text: str = Field(min_length=1, max_length=1000)
    source_lang: LangCode
    target_lang: LangCode
    context: Literal["destination", "conversation", "phrase"] = "conversation"
    speaker: Speaker = "passenger"

    @field_validator("text")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("text is empty")
        return v


class TranslateOut(BaseModel):
    translation: str | None
    source_lang: str
    target_lang: str
    detected_lang: str | None
    confidence: float
    low_confidence: bool
    provider: str
    unclear: bool
    landmarks: list[str]
    amounts: list[float]
    notice: str | None


# --- Profile -----------------------------------------------------------------


class ProfileIn(BaseModel):
    passenger_lang: LangCode
    driver_lang: LangCode
    output_mode: OutputMode = "text"
    safe_word: str = Field(default="blue umbrella", min_length=2, max_length=80)
    contact_name: str = Field(default="", max_length=80)
    contact_phone: str = Field(default="", max_length=20, pattern=r"^[0-9+\-\s()]*$")
    safe_word_variants: list[str] = Field(default_factory=list, max_length=6)
    # Text mode: speak the passenger's words to the driver too. Off by default (spec: nothing spoken automatically).
    speak_to_driver: bool = False

    @field_validator("safe_word_variants")
    @classmethod
    def _clean_variants(cls, v: list[str]) -> list[str]:
        return [s.strip()[:80] for s in v if s and s.strip()]


class ProfileOut(ProfileIn):
    model_config = ConfigDict(from_attributes=True)
    device_id: str


# --- Rides -------------------------------------------------------------------


class RideCreate(BaseModel):
    passenger_lang: LangCode
    driver_lang: LangCode
    output_mode: OutputMode = "text"
    destination_text: str = Field(default="", max_length=1000)
    destination_translation: str = Field(default="", max_length=1000)
    is_demo: bool = False


class MessageCreate(BaseModel):
    speaker: Speaker
    text: str = Field(default="", max_length=1000)
    # Language the recogniser was listening in; detection may override it.
    lang: LangCode | None = None
    # "reply": a suggested reply the passenger tapped; `translation` carries its driver text.
    kind: Literal["speech", "quick_phrase", "destination", "nav", "reply"] = "speech"
    phrase_key: str | None = Field(default=None, max_length=32)
    stt_confidence: float | None = Field(default=None, ge=0.0, le=1.0)
    overlapping: bool = False
    # Pre-translated text (demo script); skips the translation call.
    translation: str | None = Field(default=None, max_length=1000)
    # Current position, used only if the safe word triggers an SOS.
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)


class RetranslateIn(BaseModel):
    source_lang: LangCode


class AmountConfirmIn(BaseModel):
    confirmed: bool


class ReplySuggestionOut(BaseModel):
    # Phrasebook key when the reply comes from the phrasebook (sent as a quick phrase).
    key: str | None = None
    passenger_text: str
    driver_text: str


class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    seq: int
    speaker: str
    kind: str
    phrase_key: str | None
    original_text: str
    source_lang: str
    translation: str | None
    target_lang: str
    confidence: float
    low_confidence: bool = False
    provider: str
    unclear: bool
    overlapping: bool
    amounts: list[float]
    amount_confirmed: bool | None
    notice: str | None
    suggestions: list[ReplySuggestionOut] = []
    created_at: datetime


class RideOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    passenger_lang: str
    driver_lang: str
    output_mode: str
    destination_text: str
    destination_translation: str
    status: str
    is_demo: bool
    started_at: datetime
    ended_at: datetime | None


class RideDetailOut(RideOut):
    messages: list[MessageOut]


class MessageResult(BaseModel):
    """Result of posting a message. `sos_triggered` messages are never shown to the driver."""

    message: MessageOut | None
    sos_triggered: bool = False
    ride_ended: bool = False
    speak_text: str | None = None
    speak_lang: str | None = None
    repeat_prompt: str | None = None


class LearnedPhrase(BaseModel):
    key: str
    passenger_text: str
    driver_text: str


class RideSummaryOut(BaseModel):
    ride: RideOut
    message_count: int
    learned_phrases: list[LearnedPhrase]


# --- SOS ---------------------------------------------------------------------


class SosIn(BaseModel):
    trigger: Literal["safe_word", "long_press", "test"]
    ride_id: str | None = None
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)


class SosOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    ride_id: str | None
    trigger: str
    lat: float | None
    lng: float | None
    share_url: str
    contact_name: str
    contact_phone: str
    delivery: str
    created_at: datetime
    location_updated_at: datetime | None = None
    cancelled_at: datetime | None = None


class SosLocationIn(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)

