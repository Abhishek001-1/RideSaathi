"""Passenger profile persistence (one per device)."""

from sqlalchemy.orm import Session

from app.db.models import Profile
from app.schemas import ProfileIn


def get_profile(db: Session, device_id: str) -> Profile | None:
    return db.get(Profile, device_id)


def upsert_profile(db: Session, device_id: str, data: ProfileIn) -> Profile:
    profile = db.get(Profile, device_id)
    if profile is None:
        profile = Profile(device_id=device_id)
        db.add(profile)
    for field, value in data.model_dump().items():
        setattr(profile, field, value.strip() if isinstance(value, str) else value)
    db.commit()
    db.refresh(profile)
    return profile
