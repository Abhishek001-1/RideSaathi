"""Request and response models for the HTTP API."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.services.phone import normalize_phone

LangCode = Literal["hi", "en", "kn", "ta", "te", "bn", "mr", "gu", "ml", "pa", "or", "ur", "as", "ne", "kok", "mai", "sa", "sd", "ks", "doi", "brx", "mni", "sat", "bho", "raj", "bgc", "hne", "mag", "awa", "bns", "gbm", "kfy", "tcy", "kfa", "kha", "grt", "lus", "trp", "bhb", "gon", "hoc", "unr", "kru", "xx"]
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
    beta: bool = False


class StatusOut(BaseModel):
    app: str
    version: str
    translation_provider: str
    llm_enabled: bool
    stt_enabled: bool
    # Regional languages (Chhattisgarhi, Bhojpuri…) are recorded and transcribed on the server.
    regional_stt_enabled: bool = False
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
    # Typed language names, used when a language is "xx" (not listed).
    source_name: str = Field(default="", max_length=40)
    target_name: str = Field(default="", max_length=40)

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


MAX_CONTACTS = 3


class Contact(BaseModel):
    name: str = Field(default="", max_length=80)
    phone: str = Field(min_length=1, max_length=20)

    @field_validator("name")
    @classmethod
    def _strip_name(cls, v: str) -> str:
        return v.strip()

    @field_validator("phone")
    @classmethod
    def _normalize(cls, v: str) -> str:
        phone = normalize_phone(v)
        if not phone:
            raise ValueError("Phone number is required")
        return phone


class ProfileIn(BaseModel):
    passenger_lang: LangCode
    driver_lang: LangCode
    # Typed language names, used when the language is "xx" (not listed).
    passenger_lang_name: str = Field(default="", max_length=40)
    driver_lang_name: str = Field(default="", max_length=40)
    output_mode: OutputMode = "text"
    safe_word: str = Field(default="blue umbrella", min_length=2, max_length=80)
    passenger_name: str = Field(default="", max_length=80)
    passenger_phone: str = Field(default="", max_length=20)
    # Trusted contacts in priority order (first is called first).
    contacts: list[Contact] = Field(default_factory=list, max_length=MAX_CONTACTS)
    # The first contact. Older app versions send only these two fields.
    contact_name: str = Field(default="", max_length=80)
    contact_phone: str = Field(default="", max_length=20, pattern=r"^[0-9+\-\s().]*$")
    safe_word_variants: list[str] = Field(default_factory=list, max_length=6)
    # Text mode: speak the passenger's words to the driver too. Off by default (spec: nothing spoken automatically).
    speak_to_driver: bool = False
    # Screens in English; speech and translation stay in passenger_lang.
    english_screens: bool = False

    @field_validator("safe_word_variants")
    @classmethod
    def _clean_variants(cls, v: list[str]) -> list[str]:
        return [s.strip()[:80] for s in v if s and s.strip()]

    @field_validator("passenger_name")
    @classmethod
    def _strip_name(cls, v: str) -> str:
        return v.strip()

    @field_validator("passenger_phone")
    @classmethod
    def _normalize_phone(cls, v: str) -> str:
        return normalize_phone(v)

    @model_validator(mode="after")
    def _sync_contacts(self) -> "ProfileIn":
        if not self.contacts and self.contact_phone.strip():
            # Older app version (or an old saved profile): one contact in the flat fields.
            try:
                self.contacts = [Contact(name=self.contact_name, phone=self.contact_phone)]
            except ValueError:
                pass  # Keep the old value as it was rather than lose it.
        phones = [c.phone for c in self.contacts]
        if len(set(phones)) != len(phones):
            raise ValueError("The same phone number is added twice")
        if self.passenger_phone and self.passenger_phone in phones:
            raise ValueError("Your own number can't be your trusted contact")
        if self.contacts:
            self.contact_name, self.contact_phone = self.contacts[0].name, self.contacts[0].phone
        elif not self.contact_phone.strip():
            self.contact_name = ""
        return self


class ProfileOut(ProfileIn):
    model_config = ConfigDict(from_attributes=True)
    device_id: str
    # Contacts who were told they were added (phones).
    notified_contacts: list[str] = Field(default_factory=list)


# --- Rides -------------------------------------------------------------------


class RideCreate(BaseModel):
    passenger_lang: LangCode
    driver_lang: LangCode
    # Typed language names, used when the language is "xx" (not listed).
    passenger_lang_name: str = Field(default="", max_length=40)
    driver_lang_name: str = Field(default="", max_length=40)
    output_mode: OutputMode = "text"
    destination_text: str = Field(default="", max_length=1000)
    destination_translation: str = Field(default="", max_length=1000)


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
    # Ready translation (confirmed destination card or tapped reply); skips the translation call.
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
    passenger_lang_name: str = ""
    driver_lang_name: str = ""
    output_mode: str
    destination_text: str
    destination_translation: str
    status: str
    started_at: datetime
    ended_at: datetime | None


class RideDetailOut(RideOut):
    messages: list[MessageOut]


class MessageResult(BaseModel):
    """Result of posting a message. `sos_triggered` messages are never shown to the driver."""

    message: MessageOut | None
    sos_triggered: bool = False
    # The alert the safe word raised, so the phone can keep its location live and cancel it.
    sos_id: str | None = None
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
    # Phrases the passenger has since said themselves in the driver's language.
    known_phrases: list[LearnedPhrase] = []


# --- SOS ---------------------------------------------------------------------


class SosIn(BaseModel):
    trigger: Literal["safe_word", "long_press", "test"]
    ride_id: str | None = None
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)


class SosDeliveryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    purpose: str
    channel: str
    contact_index: int
    contact_name: str
    phone: str
    attempt: int
    status: str
    confirmed: bool
    created_at: datetime


class SosOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    deliveries: list[SosDeliveryOut] = []
    # Public live-location page for contacts ("" for alerts from older versions).
    track_path: str = ""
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


class TrackOut(BaseModel):
    """What a trusted contact sees on the live-location page. No login: the link itself is the secret."""

    # "active": share the location. "safe": the passenger marked themselves safe. "expired": link is over.
    status: Literal["active", "safe", "expired"]
    passenger_name: str
    passenger_phone: str
    is_test: bool
    started_at: datetime
    # Only while active.
    lat: float | None = None
    lng: float | None = None
    updated_at: datetime | None = None
    destination: str = ""


class SosLocationIn(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)

