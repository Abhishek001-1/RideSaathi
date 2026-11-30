"""Emergency safety: share live location with the trusted contact.

The prototype records the alert in the SOS log ("simulated" delivery). An SMS
or WhatsApp gateway can be plugged in at `_deliver` without touching callers.
"""

import logging
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ConflictError, NotFoundError
from app.db.models import Profile, SosEvent

logger = logging.getLogger(__name__)


def build_share_url(lat: float | None, lng: float | None) -> str:
    if lat is None or lng is None:
        return ""
    return f"https://maps.google.com/?q={lat:.6f},{lng:.6f}"


def _deliver(event: SosEvent) -> str:
    # No messaging provider is configured in the prototype.
    logger.warning("SOS raised id=%s trigger=%s (simulated delivery)", event.id, event.trigger)
    return "simulated"


def raise_sos(
    db: Session,
    device_id: str,
    *,
    trigger: str,
    ride_id: str | None = None,
    lat: float | None = None,
    lng: float | None = None,
) -> SosEvent:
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
    )
    db.add(event)
    db.flush()
    event.delivery = _deliver(event)
    db.commit()
    db.refresh(event)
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
    logger.info("SOS id=%s location updated (simulated delivery)", event.id)
    return event


def cancel_sos(db: Session, event: SosEvent) -> SosEvent:
    """The passenger is safe: tell the contact (simulated) and stop location updates."""
    if event.cancelled_at is None:
        event.cancelled_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(event)
        logger.warning("SOS id=%s cancelled: passenger marked safe (simulated delivery)", event.id)
    return event


def list_sos(db: Session, device_id: str, limit: int = 50) -> list[SosEvent]:
    stmt = (
        select(SosEvent)
        .where(SosEvent.device_id == device_id)
        .order_by(SosEvent.created_at.desc())
        .limit(limit)
    )
    return list(db.scalars(stmt))
