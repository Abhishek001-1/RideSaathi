"""ORM models."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _uuid() -> str:
    return uuid.uuid4().hex


class Profile(Base):
    """Per-device passenger settings. No account or login is needed."""

    __tablename__ = "profiles"

    device_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    passenger_lang: Mapped[str] = mapped_column(String(8), default="hi")
    driver_lang: Mapped[str] = mapped_column(String(8), default="kn")
    output_mode: Mapped[str] = mapped_column(String(8), default="text")
    safe_word: Mapped[str] = mapped_column(String(80), default="blue umbrella")
    # How speech recognition wrote the safe word when the passenger said it aloud
    # (e.g. "ब्लू अम्ब्रेला" for "blue umbrella" in Hindi recognition).
    safe_word_variants: Mapped[list] = mapped_column(JSON, default=list)
    # In Text mode, still speak the passenger's own words to the driver.
    speak_to_driver: Mapped[bool] = mapped_column(Boolean, default=False)
    contact_name: Mapped[str] = mapped_column(String(80), default="")
    contact_phone: Mapped[str] = mapped_column(String(20), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, onupdate=_now)


class Ride(Base):
    __tablename__ = "rides"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    device_id: Mapped[str] = mapped_column(String(64), index=True)
    passenger_lang: Mapped[str] = mapped_column(String(8))
    driver_lang: Mapped[str] = mapped_column(String(8))
    output_mode: Mapped[str] = mapped_column(String(8), default="text")
    destination_text: Mapped[str] = mapped_column(Text, default="")
    destination_translation: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(12), default="active")
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    messages: Mapped[list[Message]] = relationship(
        back_populates="ride", cascade="all, delete-orphan", order_by="Message.seq"
    )


class Message(Base):
    __tablename__ = "messages"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    ride_id: Mapped[str] = mapped_column(ForeignKey("rides.id", ondelete="CASCADE"), index=True)
    seq: Mapped[int] = mapped_column(Integer)
    speaker: Mapped[str] = mapped_column(String(12))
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
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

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
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    # Live location: the latest position sent while the ride continues.
    location_updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # The passenger marked themselves safe (false alarm or resolved).
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
