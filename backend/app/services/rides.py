"""Ride conversation logic.

One finished sentence comes in. The service works out who spoke and in which
language, translates it for the other person, and checks for:

- the safe word: raises a silent SOS. The words are never stored or translated.
- unclear speech: never guesses. It offers "Ask to repeat" in the driver's language.
- money: amounts said by the driver are flagged for confirmation.
- "Stop here": the ride ends once the driver has been told.
"""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import ConflictError, NotFoundError
from app.data.phrasebook import PHRASE_LABELS, PHRASES, phrase
from app.db.models import Message, Profile, Ride
from app.schemas import (
    LearnedPhrase,
    MessageCreate,
    MessageOut,
    MessageResult,
    RideCreate,
    RideOut,
    RideSummaryOut,
)
from app.services import replies
from app.services import sos as sos_service
from app.services import text_analysis as ta
from app.services.translation import TranslationRequest, TranslationService
from app.services.translation.base import ReplySuggestion

HISTORY_TURNS = 4


# Local phrases suggested after a ride so passengers slowly need the app less
# (see Round 1, activity 3); fills up the three when the ride used fewer.
LEARNED_PHRASES_KEYS = ("stop_here", "how_much", "go_slowly")


def to_message_out(message: Message, settings: Settings) -> MessageOut:
    out = MessageOut.model_validate(message)
    out.low_confidence = bool(
        message.translation and not message.unclear and message.confidence < settings.low_confidence_threshold
    )
    return out


# --- CRUD --------------------------------------------------------------------


def create_ride(db: Session, device_id: str, data: RideCreate) -> Ride:
    # Only one active ride per device: close any ride left open.
    for ride in db.scalars(select(Ride).where(Ride.device_id == device_id, Ride.status == "active")):
        ride.status = "ended"
        ride.ended_at = datetime.now(timezone.utc)
    ride = Ride(device_id=device_id, **data.model_dump())
    db.add(ride)
    db.commit()
    db.refresh(ride)
    return ride


def get_ride(db: Session, device_id: str, ride_id: str) -> Ride:
    ride = db.get(Ride, ride_id)
    if ride is None or ride.device_id != device_id:
        raise NotFoundError("Ride not found")
    return ride


def list_rides(db: Session, device_id: str, limit: int = 20) -> list[Ride]:
    stmt = select(Ride).where(Ride.device_id == device_id).order_by(Ride.started_at.desc()).limit(limit)
    return list(db.scalars(stmt))


def end_ride(db: Session, ride: Ride) -> Ride:
    if ride.status != "ended":
        ride.status = "ended"
        ride.ended_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(ride)
    return ride


def delete_ride(db: Session, ride: Ride) -> None:
    db.delete(ride)  # Messages go with it (cascade).
    db.commit()


def delete_all_rides(db: Session, device_id: str) -> int:
    rides = list(db.scalars(select(Ride).where(Ride.device_id == device_id)))
    for ride in rides:
        db.delete(ride)
    db.commit()
    return len(rides)


def resume_ride(db: Session, ride: Ride) -> Ride:
    """Undo an end (e.g. "Stop here" tapped by mistake)."""
    if ride.status != "active":
        ride.status = "active"
        ride.ended_at = None
        db.commit()
        db.refresh(ride)
    return ride


def _next_seq(db: Session, ride_id: str) -> int:
    current = db.scalar(select(func.max(Message.seq)).where(Message.ride_id == ride_id))
    return (current or 0) + 1


def _history(ride: Ride) -> tuple[tuple[str, str], ...]:
    recent = [m for m in ride.messages if m.original_text and not m.unclear][-HISTORY_TURNS:]
    return tuple((m.speaker, m.original_text) for m in recent)


def _names_for(ride: Ride, speaker: str) -> dict[str, str]:
    """Typed names of "not listed" languages, as source/target for this speaker."""
    p, d = ride.passenger_lang_name or "", ride.driver_lang_name or ""
    src, tgt = (p, d) if speaker == "passenger" else (d, p)
    return {"source_name": src, "target_name": tgt}


def _languages_for(ride: Ride, speaker: str) -> tuple[str, str]:
    if speaker == "passenger":
        return ride.passenger_lang, ride.driver_lang
    return ride.driver_lang, ride.passenger_lang


def _resolve_speaker(ride: Ride, claimed: str, text: str) -> str:
    """Identify the speaker by detected language when the script is unambiguous."""
    if ta.shares_script(ride.passenger_lang, ride.driver_lang):
        return claimed  # Same script (e.g. Hindi and Marathi): the text can't tell who spoke.
    detected, confidence = ta.detect_language(text)
    if confidence < 0.7 or detected is None or detected == "en":
        return claimed
    # Compare scripts, not codes: Marathi words may be read as Hindi, but both are Devanagari.
    if ta.shares_script(detected, ride.driver_lang):
        return "driver"
    if ta.shares_script(detected, ride.passenger_lang):
        return "passenger"
    return claimed


# --- Conversation ------------------------------------------------------------


async def post_message(
    db: Session,
    *,
    ride: Ride,
    data: MessageCreate,
    translator: TranslationService,
    settings: Settings,
) -> MessageResult:
    if ride.status != "active":
        raise ConflictError("This ride has ended", code="ride_ended")

    text = data.text.strip()
    profile = db.get(Profile, ride.device_id)

    # 1. Safe word: silent SOS, nothing is stored or sent to the driver.
    # Checked whoever's turn it is: in an emergency the passenger may speak while
    # the app is listening for the driver.
    if data.kind == "speech" and profile:
        if ta.contains_any_safe_word(text, profile.safe_word, profile.safe_word_variants):
            sos_service.raise_sos(
                db, ride.device_id, trigger="safe_word", ride_id=ride.id, lat=data.lat, lng=data.lng
            )
            return MessageResult(message=None, sos_triggered=True)

    speaker = data.speaker
    lang_hint = data.lang
    overlapping = data.overlapping
    # 2. Both talking at once: keep the clearer voice and say so (never a blend of two people).
    if data.kind == "speech" and text:
        clearer, cleaned = ta.split_overlap(text, ride.passenger_lang, ride.driver_lang)
        if clearer and cleaned:
            overlapping = True
            text = cleaned
            lang_hint = clearer
            speaker = "passenger" if clearer == ride.passenger_lang else "driver"
    if data.kind == "speech" and text and lang_hint is None:
        speaker = _resolve_speaker(ride, data.speaker, text)
    source_lang, target_lang = _languages_for(ride, speaker)
    if lang_hint and data.kind == "speech":
        source_lang = lang_hint
        if source_lang == target_lang:  # The listener's language was heard: swap roles.
            speaker = "driver" if speaker == "passenger" else "passenger"
            source_lang, target_lang = _languages_for(ride, speaker)

    message = Message(
        ride_id=ride.id,
        seq=_next_seq(db, ride.id),
        speaker=speaker,
        kind=data.kind,
        phrase_key=data.phrase_key,
        original_text=text,
        source_lang=source_lang,
        target_lang=target_lang,
        overlapping=overlapping,
        amounts=[],
    )
    result = MessageResult(message=None)

    proposed: list[ReplySuggestion] = []
    stt_unclear = data.stt_confidence is not None and 0 < data.stt_confidence < settings.unclear_stt_threshold

    if data.kind == "quick_phrase":
        key = data.phrase_key or ""
        if key not in PHRASES:
            raise NotFoundError("Unknown quick phrase")
        message.original_text = PHRASES[key][source_lang]
        message.translation = PHRASES[key][target_lang]
        message.confidence = 1.0
        message.provider = "phrasebook"
        result.ride_ended = key == "stop_here" and speaker == "passenger"

    elif not text or stt_unclear:
        message.unclear = True
        message.notice = "Couldn't hear clearly"

    elif data.translation is not None and data.kind in ("destination", "reply"):
        # The destination card the passenger already confirmed, or a suggested
        # reply (already translated and number-checked when offered).
        message.translation = data.translation
        message.confidence = 1.0
        message.provider = "suggested" if data.kind == "reply" else "confirmed"
        message.amounts = ta.extract_amounts(data.translation) or ta.extract_amounts(text)

    else:
        tr = await translator.translate(
            TranslationRequest(
                text=text,
                source_lang=source_lang,
                target_lang=target_lang,
                context="destination" if data.kind == "destination" else "conversation",
                speaker=speaker,  # type: ignore[arg-type]
                history=_history(ride),
                suggest_replies=speaker == "driver",
                **_names_for(ride, speaker),
            )
        )
        proposed = tr.suggestions
        message.translation = tr.translation
        message.confidence = tr.confidence
        message.provider = tr.provider
        message.unclear = tr.unclear
        message.amounts = tr.amounts
        message.notice = tr.notice
        if tr.unclear:
            message.notice = message.notice or "Couldn't understand clearly"

    if message.overlapping and not message.notice:
        message.notice = "Overlapping speech"

    if speaker == "driver" and not message.unclear and not message.overlapping:
        message.suggestions = replies.for_driver_message(
            original=message.original_text,
            translation=message.translation,
            amounts=message.amounts,
            passenger_lang=ride.passenger_lang,
            driver_lang=ride.driver_lang,
            proposed=proposed,
        )

    if speaker == "passenger" and data.kind == "speech" and ta.is_stop_request(text):
        result.ride_ended = True

    if message.unclear or message.overlapping:
        # The button speaks "Please say that again" to whoever was unclear.
        result.repeat_prompt = phrase("repeat", source_lang)

    db.add(message)
    db.commit()
    db.refresh(message)

    if result.ride_ended:
        end_ride(db, ride)

    if message.translation:
        result.speak_text = message.translation
        result.speak_lang = target_lang
    result.message = to_message_out(message, settings)
    return result


async def retranslate(
    db: Session,
    *,
    ride: Ride,
    message_id: str,
    source_lang: str,
    translator: TranslationService,
    settings: Settings,
) -> MessageOut:
    message = db.get(Message, message_id)
    if message is None or message.ride_id != ride.id:
        raise NotFoundError("Message not found")
    if not message.original_text:
        raise ConflictError("Nothing to re-translate", code="empty_message")

    # The re-chosen language decides who spoke and who should hear it.
    if source_lang == ride.driver_lang:
        speaker = "driver"
    elif source_lang == ride.passenger_lang:
        speaker = "passenger"
    else:
        speaker = message.speaker
    _, target_lang = _languages_for(ride, speaker)

    tr = await translator.translate(
        TranslationRequest(
            text=message.original_text,
            source_lang=source_lang,
            target_lang=target_lang,
            speaker=speaker,  # type: ignore[arg-type]
            suggest_replies=speaker == "driver",
            **_names_for(ride, speaker),
        )
    )
    message.speaker = speaker
    message.source_lang = source_lang
    message.target_lang = target_lang
    message.translation = tr.translation
    message.confidence = tr.confidence
    message.provider = tr.provider
    message.unclear = tr.unclear
    message.amounts = tr.amounts
    message.notice = tr.notice
    message.suggestions = (
        replies.for_driver_message(
            original=message.original_text,
            translation=tr.translation if not tr.unclear else None,
            amounts=tr.amounts,
            passenger_lang=ride.passenger_lang,
            driver_lang=ride.driver_lang,
            proposed=tr.suggestions,
        )
        if speaker == "driver"
        else []
    )
    db.commit()
    db.refresh(message)
    return to_message_out(message, settings)


def confirm_amount(db: Session, ride: Ride, message_id: str, confirmed: bool, settings: Settings) -> MessageOut:
    message = db.get(Message, message_id)
    if message is None or message.ride_id != ride.id:
        raise NotFoundError("Message not found")
    if not message.amounts:
        raise ConflictError("This message has no amount", code="no_amount")
    message.amount_confirmed = confirmed
    db.commit()
    db.refresh(message)
    return to_message_out(message, settings)


def ride_summary(ride: Ride) -> RideSummaryOut:
    used = [m.phrase_key for m in ride.messages if m.phrase_key in PHRASE_LABELS and m.phrase_key != "intro"]
    keys = list(dict.fromkeys([*used, *LEARNED_PHRASES_KEYS]))[:3]
    learned = [
        LearnedPhrase(
            key=k,
            passenger_text=PHRASES[k][ride.passenger_lang],
            driver_text=PHRASES[k][ride.driver_lang],
        )
        for k in keys
    ]
    return RideSummaryOut(
        ride=RideOut.model_validate(ride),
        message_count=len(ride.messages),
        learned_phrases=learned,
    )
