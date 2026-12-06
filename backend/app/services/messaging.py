"""Outgoing SMS, WhatsApp and voice calls through Twilio's REST API.

Every function works without Twilio keys: messages are then "simulated"
(written to the log), so the app and the demo never break. Calls are plain
HTTPS with httpx, so no Twilio SDK is needed.
"""

import base64
import hashlib
import hmac
import logging
from typing import Literal

import httpx

from app.core.config import Settings, get_settings
from app.services.phone import mask_phone

logger = logging.getLogger(__name__)

Delivery = Literal["sent", "simulated", "failed"]

_API = "https://api.twilio.com/2010-04-01"


def _auth(s: Settings) -> tuple[str, str]:
    return (s.twilio_account_sid.strip(), s.twilio_auth_token.strip())


def _send_message(to: str, sender: str, body: str, s: Settings) -> Delivery:
    try:
        r = httpx.post(
            f"{_API}/Accounts/{s.twilio_account_sid.strip()}/Messages.json",
            data={"To": to, "From": sender, "Body": body},
            auth=_auth(s),
            timeout=s.messaging_timeout_seconds,
        )
    except httpx.HTTPError as exc:
        logger.error("Message to %s failed: %s", mask_phone(to.removeprefix("whatsapp:")), exc)
        return "failed"
    if r.status_code >= 400:
        logger.error("Message to %s rejected (%s): %s", mask_phone(to.removeprefix("whatsapp:")), r.status_code, r.text[:300])
        return "failed"
    return "sent"


def send_sms(to: str, body: str, settings: Settings | None = None) -> Delivery:
    s = settings or get_settings()
    if not s.sms_enabled:
        logger.info("SMS to %s (simulated): %s", mask_phone(to), body)
        return "simulated"
    return _send_message(to, s.twilio_sms_from.strip(), body, s)


def send_whatsapp(to: str, body: str, settings: Settings | None = None) -> Delivery:
    s = settings or get_settings()
    if not s.whatsapp_enabled:
        logger.info("WhatsApp to %s (simulated): %s", mask_phone(to), body)
        return "simulated"
    sender = s.twilio_whatsapp_from.strip().removeprefix("whatsapp:")
    return _send_message(f"whatsapp:{to}", f"whatsapp:{sender}", body, s)



# --- Voice calls -------------------------------------------------------------------

# Twilio call states that mean the call is over.
FINAL_CALL_STATES = {"completed", "busy", "failed", "no-answer", "canceled"}


def start_call(to: str, twiml: str, from_: str, settings: Settings | None = None) -> tuple[Delivery, str]:
    """Place a call that plays `twiml`. Returns (delivery, call sid)."""
    s = settings or get_settings()
    if not s.voice_enabled:
        logger.info("Call to %s (simulated)", mask_phone(to))
        return "simulated", ""
    try:
        r = httpx.post(
            f"{_API}/Accounts/{s.twilio_account_sid.strip()}/Calls.json",
            data={"To": to, "From": from_, "Twiml": twiml, "Timeout": str(s.call_ring_seconds)},
            auth=_auth(s),
            timeout=s.messaging_timeout_seconds,
        )
    except httpx.HTTPError as exc:
        logger.error("Call to %s failed: %s", mask_phone(to), exc)
        return "failed", ""
    if r.status_code >= 400:
        logger.error("Call to %s rejected (%s): %s", mask_phone(to), r.status_code, r.text[:300])
        return "failed", ""
    return "sent", r.json().get("sid", "")


def call_status(sid: str, settings: Settings | None = None) -> str | None:
    """Twilio's status for a call (queued, ringing, in-progress, completed, no-answer…), or None if unknown."""
    s = settings or get_settings()
    try:
        r = httpx.get(
            f"{_API}/Accounts/{s.twilio_account_sid.strip()}/Calls/{sid}.json",
            auth=_auth(s),
            timeout=s.messaging_timeout_seconds,
        )
    except httpx.HTTPError:
        return None
    return r.json().get("status") if r.status_code < 400 else None


def end_call(sid: str, settings: Settings | None = None) -> None:
    """Hang up a call that is ringing or in progress (the passenger is safe)."""
    s = settings or get_settings()
    if not sid or not s.voice_enabled:
        return
    try:
        httpx.post(
            f"{_API}/Accounts/{s.twilio_account_sid.strip()}/Calls/{sid}.json",
            data={"Status": "completed"},
            auth=_auth(s),
            timeout=s.messaging_timeout_seconds,
        )
    except httpx.HTTPError as exc:
        logger.warning("Couldn't end call %s: %s", sid, exc)


def is_verified_caller_id(phone: str, settings: Settings | None = None) -> bool:
    """True when `phone` is a Verified Caller ID on the Twilio account, so calls may show it."""
    s = settings or get_settings()
    if not phone or not s.voice_enabled:
        return False
    try:
        r = httpx.get(
            f"{_API}/Accounts/{s.twilio_account_sid.strip()}/OutgoingCallerIds.json",
            params={"PhoneNumber": phone},
            auth=_auth(s),
            timeout=s.messaging_timeout_seconds,
        )
    except httpx.HTTPError:
        return False
    return r.status_code < 400 and bool(r.json().get("outgoing_caller_ids"))


def valid_twilio_signature(url: str, params: dict[str, str], signature: str, settings: Settings | None = None) -> bool:
    """Check a request really came from Twilio (X-Twilio-Signature)."""
    s = settings or get_settings()
    token = s.twilio_auth_token.strip()
    if not token:
        return False
    payload = url + "".join(k + params[k] for k in sorted(params))
    digest = hmac.new(token.encode(), payload.encode(), hashlib.sha1).digest()
    return hmac.compare_digest(base64.b64encode(digest).decode(), signature or "")
