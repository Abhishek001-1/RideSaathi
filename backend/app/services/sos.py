"""Emergency safety: share the passenger's location with their trusted contacts.

Every alert is recorded in the SOS log. Messages and calls to the contacts are
sent in the background by `sos_alerts` (simulated when Twilio isn't set up).
"""

import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ConflictError, NotFoundError
from app.db.models import Profile, Ride, SosEvent
from app.schemas import TrackOut
from app.services import sos_alerts

logger = logging.getLogger(__name__)


def build_share_url(lat: float | None, lng: float | None) -> str:
    if lat is None or lng is None:
        return ""
    return f"https://maps.google.com/?q={lat:.6f},{lng:.6f}"


def _initial_delivery(event: SosEvent) -> str:
    if not event.contacts:
        return "no_contact"
    return "sending" if get_settings().twilio_enabled else "simulated"


def raise_sos(
    db: Session,
    device_id: str,
    *,
    trigger: str,
    ride_id: str | None = None,
    lat: float | None = None,
    lng: float | None = None,
) -> SosEvent:
    # One live alert per ride: the safe word said twice, a long press after the safe word, or a
    # retry whose first request did get through must not start a second round of calls to the family.
    if trigger != "test":
        existing = _open_alert(db, device_id, ride_id)
        if existing is not None:
            if lat is not None and lng is not None:
                update_location(db, existing, lat, lng)
            logger.info("SOS id=%s raised again (trigger=%s): kept the open alert", existing.id, trigger)
            return existing

    profile = db.get(Profile, device_id)
    event = SosEvent(
        device_id=device_id,
        ride_id=ride_id,
        trigger=trigger,
        lat=lat,
        lng=lng,
        share_url=build_share_url(lat, lng),
        contact_name=profile.contact_name if profile else "",
        contact_phone=profile.contact_phone if profile else "",
        passenger_name=profile.passenger_name if profile else "",
        passenger_phone=profile.passenger_phone if profile else "",
        passenger_lang=profile.passenger_lang if profile else "en",
        contacts=list(profile.contacts or []) if profile else [],
    )
    event.delivery = _initial_delivery(event)
    db.add(event)
    db.commit()
    db.refresh(event)
    logger.warning("SOS raised id=%s trigger=%s contacts=%d delivery=%s",
                   event.id, event.trigger, len(event.contacts), event.delivery)
    sos_alerts.dispatch_alert(event)
    return event


def _open_alert(db: Session, device_id: str, ride_id: str | None) -> SosEvent | None:
    """The newest alert for this ride (or for no ride) that is not cancelled and still live."""
    stmt = (
        select(SosEvent)
        .where(
            SosEvent.device_id == device_id,
            SosEvent.ride_id.is_(None) if ride_id is None else SosEvent.ride_id == ride_id,
            SosEvent.cancelled_at.is_(None),
            SosEvent.trigger != "test",
        )
        .order_by(SosEvent.created_at.desc())
        .limit(1)
    )
    event = db.scalar(stmt)
    if event is None or datetime.now(timezone.utc) > _aware(event.created_at) + LINK_MAX_AGE:
        return None
    return event


def get_sos(db: Session, device_id: str, sos_id: str) -> SosEvent:
    event = db.get(SosEvent, sos_id)
    if event is None or event.device_id != device_id:
        raise NotFoundError("Alert not found")
    return event


def update_location(db: Session, event: SosEvent, lat: float, lng: float) -> SosEvent:
    """Keep the shared link pointing at the passenger's latest position."""
    if event.cancelled_at is not None:
        raise ConflictError("This alert was cancelled", code="sos_cancelled")
    event.lat, event.lng = lat, lng
    event.share_url = build_share_url(lat, lng)
    event.location_updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(event)
    # No message per update: contacts already have the location link.
    logger.info("SOS id=%s location updated", event.id)
    return event


def cancel_sos(db: Session, event: SosEvent) -> SosEvent:
    """The passenger is safe: stop calls and location updates, and tell every contact."""
    if event.cancelled_at is None:
        event.cancelled_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(event)
        logger.warning("SOS id=%s cancelled: passenger marked safe", event.id)
        sos_alerts.dispatch_safe(event)
    return event


def list_sos(db: Session, device_id: str, limit: int = 50) -> list[SosEvent]:
    stmt = (
        select(SosEvent)
        .where(SosEvent.device_id == device_id)
        .order_by(SosEvent.created_at.desc())
        .limit(limit)
    )
    return list(db.scalars(stmt))


# --- Public live-location page -------------------------------------------------------

LINK_AFTER_RIDE = timedelta(hours=1)
LINK_MAX_AGE = timedelta(hours=12)


def _aware(dt: datetime | None) -> datetime | None:
    # SQLite gives back naive datetimes; they were stored as UTC.
    return dt.replace(tzinfo=timezone.utc) if dt is not None and dt.tzinfo is None else dt


def track_status(db: Session, token: str) -> TrackOut:
    """What a trusted contact sees at /track/<token>. Shows the location only while the alert is active."""
    event = db.scalar(select(SosEvent).where(SosEvent.track_token == token)) if token else None
    if event is None:
        raise NotFoundError("This link isn't valid", code="unknown_link")

    ride = db.get(Ride, event.ride_id) if event.ride_id else None
    now = datetime.now(timezone.utc)
    ends = _aware(event.created_at) + LINK_MAX_AGE
    if ride is not None and ride.ended_at is not None:
        ends = min(ends, _aware(ride.ended_at) + LINK_AFTER_RIDE)

    if event.cancelled_at is not None:
        status = "safe"
    elif now > ends:
        status = "expired"
    else:
        status = "active"

    out = TrackOut(
        status=status,
        passenger_name=event.passenger_name,
        passenger_phone=event.passenger_phone,
        is_test=event.trigger == "test",
        started_at=_aware(event.created_at),
    )
    if status == "active":
        out.lat, out.lng = event.lat, event.lng
        out.updated_at = _aware(event.location_updated_at or event.created_at)
        out.destination = ride.destination_text if ride is not None else ""
    return out
