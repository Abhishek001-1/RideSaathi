"""Emergency safety: share live location with the trusted contact.

The prototype records the alert in the SOS log ("simulated" delivery). An SMS
or WhatsApp gateway can be plugged in at `_deliver` without touching callers.
"""

import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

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


def list_sos(db: Session, device_id: str, limit: int = 50) -> list[SosEvent]:
    stmt = (
        select(SosEvent)
        .where(SosEvent.device_id == device_id)
        .order_by(SosEvent.created_at.desc())
        .limit(limit)
    )
    return list(db.scalars(stmt))
