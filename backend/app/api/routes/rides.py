"""Ride sessions and the live conversation."""

from fastapi import APIRouter, status

from app.api.deps import AppSettings, DbSession, DeviceId, Translator
from app.schemas import (
    AmountConfirmIn,
    MessageCreate,
    MessageOut,
    MessageResult,
    RetranslateIn,
    RideCreate,
    RideDetailOut,
    RideOut,
    RideSummaryOut,
)
from app.services import rides as ride_service

router = APIRouter(prefix="/rides", tags=["rides"])


@router.post("", response_model=RideOut, status_code=status.HTTP_201_CREATED)
def create_ride(body: RideCreate, db: DbSession, device_id: DeviceId) -> RideOut:
    return RideOut.model_validate(ride_service.create_ride(db, device_id, body))


@router.get("", response_model=list[RideOut])
def list_rides(db: DbSession, device_id: DeviceId) -> list[RideOut]:
    return [RideOut.model_validate(r) for r in ride_service.list_rides(db, device_id)]


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
def delete_all_rides(db: DbSession, device_id: DeviceId) -> None:
    """Privacy: remove every ride and conversation recorded for this device."""
    ride_service.delete_all_rides(db, device_id)


@router.delete("/{ride_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_ride(ride_id: str, db: DbSession, device_id: DeviceId) -> None:
    ride_service.delete_ride(db, ride_service.get_ride(db, device_id, ride_id))


@router.get("/{ride_id}", response_model=RideDetailOut)
def get_ride(ride_id: str, db: DbSession, device_id: DeviceId, settings: AppSettings) -> RideDetailOut:
    ride = ride_service.get_ride(db, device_id, ride_id)
    out = RideDetailOut.model_validate(ride, from_attributes=True)
    out.messages = [ride_service.to_message_out(m, settings) for m in ride.messages]
    return out


@router.post("/{ride_id}/messages", response_model=MessageResult)
async def post_message(
    ride_id: str,
    body: MessageCreate,
    db: DbSession,
    device_id: DeviceId,
    translator: Translator,
    settings: AppSettings,
) -> MessageResult:
    ride = ride_service.get_ride(db, device_id, ride_id)
    return await ride_service.post_message(db, ride=ride, data=body, translator=translator, settings=settings)


@router.post("/{ride_id}/messages/{message_id}/retranslate", response_model=MessageOut)
async def retranslate(
    ride_id: str,
    message_id: str,
    body: RetranslateIn,
    db: DbSession,
    device_id: DeviceId,
    translator: Translator,
    settings: AppSettings,
) -> MessageOut:
    ride = ride_service.get_ride(db, device_id, ride_id)
    return await ride_service.retranslate(
        db, ride=ride, message_id=message_id, source_lang=body.source_lang, translator=translator, settings=settings
    )


@router.post("/{ride_id}/messages/{message_id}/amount", response_model=MessageOut)
def confirm_amount(
    ride_id: str,
    message_id: str,
    body: AmountConfirmIn,
    db: DbSession,
    device_id: DeviceId,
    settings: AppSettings,
) -> MessageOut:
    ride = ride_service.get_ride(db, device_id, ride_id)
    return ride_service.confirm_amount(db, ride, message_id, body.confirmed, settings)


@router.post("/{ride_id}/end", response_model=RideOut)
def end_ride(ride_id: str, db: DbSession, device_id: DeviceId) -> RideOut:
    ride = ride_service.get_ride(db, device_id, ride_id)
    return RideOut.model_validate(ride_service.end_ride(db, ride))


@router.post("/{ride_id}/resume", response_model=RideOut)
def resume_ride(ride_id: str, db: DbSession, device_id: DeviceId) -> RideOut:
    ride = ride_service.get_ride(db, device_id, ride_id)
    return RideOut.model_validate(ride_service.resume_ride(db, ride))


@router.get("/{ride_id}/summary", response_model=RideSummaryOut)
def ride_summary(ride_id: str, db: DbSession, device_id: DeviceId) -> RideSummaryOut:
    return ride_service.ride_summary(db, ride_service.get_ride(db, device_id, ride_id))
