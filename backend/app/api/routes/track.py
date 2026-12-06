"""Public live-location page data for trusted contacts. No device id: the link itself is the secret."""

from fastapi import APIRouter, Response

from app.api.deps import DbSession
from app.schemas import TrackOut
from app.services import sos as sos_service

router = APIRouter(prefix="/track", tags=["safety"])


@router.get("/{token}", response_model=TrackOut)
def track(token: str, db: DbSession, response: Response) -> TrackOut:
    # Never cached: a contact must always see the newest position.
    response.headers["Cache-Control"] = "no-store"
    # The link must not leak to other sites through the Referer header.
    response.headers["Referrer-Policy"] = "no-referrer"
    return sos_service.track_status(db, token)
