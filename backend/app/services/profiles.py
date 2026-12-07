"""Passenger profile persistence (one per device), and telling new contacts they were added."""

import logging

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.models import Profile
from app.db.session import SessionLocal
from app.schemas import ProfileIn
from app.services import messaging
from app.services.phone import mask_phone

logger = logging.getLogger(__name__)


def get_profile(db: Session, device_id: str) -> Profile | None:
    return db.get(Profile, device_id)


def _apply(profile: Profile, data: ProfileIn) -> None:
    for field, value in data.model_dump().items():
        setattr(profile, field, value.strip() if isinstance(value, str) else value)


def upsert_profile(db: Session, device_id: str, data: ProfileIn) -> Profile:
    profile = db.get(Profile, device_id)
    if profile is None:
        profile = Profile(device_id=device_id)
        db.add(profile)
    _apply(profile, data)
    try:
        db.commit()
    except IntegrityError:
        # Two saves for a new device raced (e.g. startup re-sync + first save):
        # the other one inserted the row first, so update it instead.
        db.rollback()
        profile = db.get(Profile, device_id)
        if profile is None:
            raise
        _apply(profile, data)
        db.commit()
    db.refresh(profile)
    return profile


# --- "You were added as a safety contact" -------------------------------------------


def welcome_message(passenger_name: str, passenger_phone: str) -> str:
    who = f"{passenger_name} ({passenger_phone})" if passenger_phone else passenger_name
    return (
        f"RideSaathi: {who} added you as their trusted safety contact. "
        "If they ever feel unsafe during a ride, you'll get an alert with their live location. "
        "No action is needed now."
    )


def claim_new_contacts(db: Session, profile: Profile) -> list[dict]:
    """Contacts not yet told they were added. They are marked as told now, so two
    quick saves don't message the same person twice; a failed send un-marks them.

    Waits until the passenger has a name, so the message says who added them.
    """
    if not profile.passenger_name:
        return []
    notified = list(profile.notified_contacts or [])
    new = [c for c in (profile.contacts or []) if c.get("phone") and c["phone"] not in notified]
    if new:
        profile.notified_contacts = notified + [c["phone"] for c in new]
        db.commit()
        db.refresh(profile)
    return new


def send_welcome_messages(device_id: str, contacts: list[dict], passenger_name: str, passenger_phone: str) -> None:
    """Background task: SMS + WhatsApp to each new contact."""
    body = welcome_message(passenger_name, passenger_phone)
    failed: list[str] = []
    for contact in contacts:
        phone = contact["phone"]
        results = (messaging.send_sms(phone, body), messaging.send_whatsapp(phone, body))
        logger.info("Welcome to contact %s: sms=%s whatsapp=%s", mask_phone(phone), *results)
        if all(r == "failed" for r in results):
            failed.append(phone)
    if failed:
        # Try again on the next save.
        with SessionLocal() as db:
            profile = db.get(Profile, device_id)
            if profile is not None:
                profile.notified_contacts = [p for p in (profile.notified_contacts or []) if p not in failed]
                db.commit()
