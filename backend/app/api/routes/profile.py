"""Passenger profile (language, output mode, trusted contact, safe word)."""

from fastapi import APIRouter

from app.api.deps import DbSession, DeviceId
from app.core.errors import NotFoundError
from app.schemas import ProfileIn, ProfileOut
from app.services import profiles

router = APIRouter(prefix="/profile", tags=["profile"])


@router.get("", response_model=ProfileOut)
def get_profile(db: DbSession, device_id: DeviceId) -> ProfileOut:
    profile = profiles.get_profile(db, device_id)
    if profile is None:
        raise NotFoundError("No profile yet", code="no_profile")
    return ProfileOut.model_validate(profile)


@router.put("", response_model=ProfileOut)
def put_profile(body: ProfileIn, db: DbSession, device_id: DeviceId) -> ProfileOut:
    return ProfileOut.model_validate(profiles.upsert_profile(db, device_id, body))
