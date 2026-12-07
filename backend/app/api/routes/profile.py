"""Passenger profile (language, output mode, name and phone, trusted contacts, safe word)."""

from fastapi import APIRouter, BackgroundTasks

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
def put_profile(body: ProfileIn, db: DbSession, device_id: DeviceId, tasks: BackgroundTasks) -> ProfileOut:
    profile = profiles.upsert_profile(db, device_id, body)
    new_contacts = profiles.claim_new_contacts(db, profile)
    if new_contacts:
        tasks.add_task(
            profiles.send_welcome_messages, device_id, new_contacts, profile.passenger_name, profile.passenger_phone
        )
    return ProfileOut.model_validate(profile)
