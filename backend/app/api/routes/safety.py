"""Emergency SOS: share the passenger's location with their trusted contacts."""

from fastapi import APIRouter, HTTPException, Request, Response, status

from app.api.deps import AppSettings, DbSession, DeviceId
from app.schemas import SosIn, SosLocationIn, SosOut
from app.services import messaging, sos_alerts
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


@router.get("/{sos_id}", response_model=SosOut)
def get_alert(sos_id: str, db: DbSession, device_id: DeviceId) -> SosOut:
    """One alert, so the phone can follow whether it reached anyone."""
    return SosOut.model_validate(sos_service.get_sos(db, device_id, sos_id))


@router.post("/calls/{delivery_id}/gather", include_in_schema=False)
async def call_key_press(delivery_id: str, request: Request, db: DbSession, settings: AppSettings) -> Response:
    """Twilio reports the key the contact pressed during an SOS call ("1" = got it)."""
    params = {k: str(v) for k, v in (await request.form()).items()}
    url = f"{settings.callback_base_url}/api/sos/calls/{delivery_id}/gather"
    if not messaging.valid_twilio_signature(url, params, request.headers.get("X-Twilio-Signature", ""), settings):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not from Twilio")
    result = sos_alerts.record_key_press(db, delivery_id, params.get("Digits", ""))
    if result is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Unknown call")
    lang, confirmed = result
    return Response(sos_alerts.gather_reply_twiml(lang, confirmed), media_type="application/xml")


@router.post("/{sos_id}/location", response_model=SosOut)
def update_location(sos_id: str, body: SosLocationIn, db: DbSession, device_id: DeviceId) -> SosOut:
    event = sos_service.get_sos(db, device_id, sos_id)
    return SosOut.model_validate(sos_service.update_location(db, event, body.lat, body.lng))


@router.post("/{sos_id}/cancel", response_model=SosOut)
def cancel(sos_id: str, db: DbSession, device_id: DeviceId) -> SosOut:
    return SosOut.model_validate(sos_service.cancel_sos(db, sos_service.get_sos(db, device_id, sos_id)))
