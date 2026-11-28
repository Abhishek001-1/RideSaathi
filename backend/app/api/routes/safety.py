"""Emergency SOS: share live location with the trusted contact."""

from fastapi import APIRouter, status

from app.api.deps import DbSession, DeviceId
from app.schemas import SosIn, SosOut
from app.services import sos as sos_service

router = APIRouter(prefix="/sos", tags=["safety"])


@router.post("", response_model=SosOut, status_code=status.HTTP_201_CREATED)
def raise_sos(body: SosIn, db: DbSession, device_id: DeviceId) -> SosOut:
    event = sos_service.raise_sos(
        db, device_id, trigger=body.trigger, ride_id=body.ride_id, lat=body.lat, lng=body.lng
    )
    return SosOut.model_validate(event)


@router.get("", response_model=list[SosOut])
def sos_log(db: DbSession, device_id: DeviceId) -> list[SosOut]:
    return [SosOut.model_validate(e) for e in sos_service.list_sos(db, device_id)]
