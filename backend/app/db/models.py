"""ORM models."""

from __future__ import annotations

import secrets
import uuid
from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.types import TypeDecorator
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base


class UTCDateTime(TypeDecorator):
    """A UTC timestamp that comes back from SQLite with its timezone.

    SQLite drops the offset, so without this the API would send "15:04" with no zone
    and phones in India would show it 5 h 30 min off.
    """

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is not None and value.tzinfo is not None:
            value = value.astimezone(timezone.utc)
        return value

    def process_result_value(self, value, dialect):
        if value is not None and value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _uuid() -> str:
    return uuid.uuid4().hex


def _track_token() -> str:
    return secrets.token_urlsafe(16)


class Profile(Base):
    """Per-device passenger settings. No account or login is needed."""

    __tablename__ = "profiles"

    device_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    passenger_lang: Mapped[str] = mapped_column(String(8), default="hi")
    driver_lang: Mapped[str] = mapped_column(String(8), default="kn")
    # Typed language names, used when the language is "xx" (not listed).
    passenger_lang_name: Mapped[str] = mapped_column(String(40), default="")
    driver_lang_name: Mapped[str] = mapped_column(String(40), default="")
    output_mode: Mapped[str] = mapped_column(String(8), default="text")
    safe_word: Mapped[str] = mapped_column(String(80), default="blue umbrella")
    # How speech recognition wrote the safe word when the passenger said it aloud
    # (e.g. "ब्लू अम्ब्रेला" for "blue umbrella" in Hindi recognition).
    safe_word_variants: Mapped[list] = mapped_column(JSON, default=list)
    # In Text mode, still speak the passenger's own words to the driver.
    speak_to_driver: Mapped[bool] = mapped_column(Boolean, default=False)
    # Show screens in English while the passenger still speaks their own language.
    english_screens: Mapped[bool] = mapped_column(Boolean, default=False)
    # The passenger, so contacts know which person an alert is about.
    passenger_name: Mapped[str] = mapped_column(String(80), default="")
    passenger_phone: Mapped[str] = mapped_column(String(20), default="")
    # Trusted contacts in priority order: [{name, phone}], at most 3.
    contacts: Mapped[list] = mapped_column(JSON, default=list)
    # Phones already sent the "you were added as a safety contact" message.
    notified_contacts: Mapped[list] = mapped_column(JSON, default=list)
    # The first contact, kept for the SOS log and older app versions.
    contact_name: Mapped[str] = mapped_column(String(80), default="")
    contact_phone: Mapped[str] = mapped_column(String(20), default="")
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), default=_now)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime(), default=_now, onupdate=_now)

class Ride(Base):
    __tablename__ = "rides"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    device_id: Mapped[str] = mapped_column(String(64), index=True)
    passenger_lang: Mapped[str] = mapped_column(String(8))
    driver_lang: Mapped[str] = mapped_column(String(8))
    # Typed language names, used when the language is "xx" (not listed).
    passenger_lang_name: Mapped[str] = mapped_column(String(40), default="")
    driver_lang_name: Mapped[str] = mapped_column(String(40), default="")
    output_mode: Mapped[str] = mapped_column(String(8), default="text")
    destination_text: Mapped[str] = mapped_column(Text, default="")
    destination_translation: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(12), default="active")
    # No longer used (the demo ride was removed); kept so existing databases still load.
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    started_at: Mapped[datetime] = mapped_column(UTCDateTime(), default=_now)
    ended_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)

    messages: Mapped[list[Message]] = relationship(
        back_populates="ride", cascade="all, delete-orphan", order_by="Message.seq"
    )


class Message(Base):
    __tablename__ = "messages"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    ride_id: Mapped[str] = mapped_column(ForeignKey("rides.id", ondelete="CASCADE"), index=True)
    seq: Mapped[int] = mapped_column(Integer)
    speaker: Mapped[str] = mapped_column(String(12))
    # Whose turn the app was listening for. Differs from speaker when the other
    # language was heard; "passenger" here with the driver's language means the
    # passenger tried the driver's language themselves (see services/learning.py).
    claimed_speaker: Mapped[str] = mapped_column(String(12), default="")
    kind: Mapped[str] = mapped_column(String(16), default="speech")
    phrase_key: Mapped[str | None] = mapped_column(String(32), nullable=True)
    original_text: Mapped[str] = mapped_column(Text, default="")
    source_lang: Mapped[str] = mapped_column(String(8))
    translation: Mapped[str | None] = mapped_column(Text, nullable=True)
    target_lang: Mapped[str] = mapped_column(String(8))
    confidence: Mapped[float] = mapped_column(Float, default=0.0)
    provider: Mapped[str] = mapped_column(String(16), default="none")
    unclear: Mapped[bool] = mapped_column(Boolean, default=False)
    overlapping: Mapped[bool] = mapped_column(Boolean, default=False)
    amounts: Mapped[list] = mapped_column(JSON, default=list)
    amount_confirmed: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    notice: Mapped[str | None] = mapped_column(String(200), nullable=True)
    # Replies the passenger can tap after a driver message: [{key, passenger_text, driver_text}].
    suggestions: Mapped[list] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), default=_now)

    ride: Mapped[Ride] = relationship(back_populates="messages")


class SosEvent(Base):
    __tablename__ = "sos_events"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    device_id: Mapped[str] = mapped_column(String(64), index=True)
    ride_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    trigger: Mapped[str] = mapped_column(String(16))
    lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    lng: Mapped[float | None] = mapped_column(Float, nullable=True)
    share_url: Mapped[str] = mapped_column(String(300), default="")
    contact_name: Mapped[str] = mapped_column(String(80), default="")
    contact_phone: Mapped[str] = mapped_column(String(20), default="")
    delivery: Mapped[str] = mapped_column(String(16), default="simulated")
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), default=_now)
    # Live location: the latest position sent while the ride continues.
    location_updated_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
    # The passenger marked themselves safe (false alarm or resolved).
    cancelled_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
    # Copied from the profile when the alert is raised, so later profile edits don't change who is reached.
    passenger_name: Mapped[str] = mapped_column(String(80), default="")
    passenger_phone: Mapped[str] = mapped_column(String(20), default="")
    passenger_lang: Mapped[str] = mapped_column(String(8), default="en")
    contacts: Mapped[list] = mapped_column(JSON, default=list)
    # Secret part of the public live-location link (/track/<token>). Empty for alerts from older versions.
    track_token: Mapped[str] = mapped_column(String(32), default=_track_token, index=True)

    @property
    def track_path(self) -> str:
        return f"/track/{self.track_token}" if self.track_token else ""

    deliveries: Mapped[list[SosDelivery]] = relationship(
        back_populates="event", cascade="all, delete-orphan", order_by="SosDelivery.created_at"
    )


class SosDelivery(Base):
    """One message or call to one contact about an alert."""

    __tablename__ = "sos_deliveries"

    # Also the secret in the call's key-press URL, so it must stay unguessable.
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    sos_id: Mapped[str] = mapped_column(ForeignKey("sos_events.id", ondelete="CASCADE"), index=True)
    # "alert" when the alert is raised, "safe" when the passenger marks themselves safe.
    purpose: Mapped[str] = mapped_column(String(8), default="alert")
    channel: Mapped[str] = mapped_column(String(10))  # sms | whatsapp | call
    contact_index: Mapped[int] = mapped_column(Integer, default=0)
    contact_name: Mapped[str] = mapped_column(String(80), default="")
    phone: Mapped[str] = mapped_column(String(20))
    attempt: Mapped[int] = mapped_column(Integer, default=1)
    # sent | simulated | failed, or for calls Twilio's status (ringing, completed, no-answer, busy…)
    status: Mapped[str] = mapped_column(String(16), default="queued")
    # The contact pressed 1 during the call.
    confirmed: Mapped[bool] = mapped_column(Boolean, default=False)
    provider_sid: Mapped[str] = mapped_column(String(64), default="")
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), default=_now)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime(), default=_now, onupdate=_now)

    event: Mapped[SosEvent] = relationship(back_populates="deliveries")
