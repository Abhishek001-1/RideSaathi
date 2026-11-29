"""Passenger profile persistence (one per device)."""

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.models import Profile
from app.schemas import ProfileIn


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
