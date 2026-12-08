"""Reaching trusted contacts when an SOS is raised, and when the passenger is safe again.

When an alert is raised (all in the background, so the SOS request returns at once):
- every contact gets an SMS and a WhatsApp message with the passenger's name, number and location;
- at the same time, contacts are called one by one in priority order. Each call plays the alert in the
  passenger's language and in English, then asks the contact to press 1. A contact who doesn't answer
  or press 1 is called once more after about a minute, then the next contact is called. Calling stops
  as soon as someone confirms, or the passenger marks themselves safe.

When the passenger marks themselves safe, every contact gets an SMS and a WhatsApp message (no call),
and a call still in progress is hung up.

Location updates send nothing: the link in the first message already points at the passenger.
Without Twilio keys every message and call is "simulated" (logged), so the demo never breaks.
"""

import logging
import threading
import time
from collections.abc import Callable
from datetime import datetime, timedelta, timezone
from xml.sax.saxutils import escape

from sqlalchemy import select

from app.core.config import Settings, get_settings
from app.db.models import SosDelivery, SosEvent
from app.db.session import SessionLocal
from app.services import messaging
from app.services.phone import mask_phone

logger = logging.getLogger(__name__)

# Swapped for a synchronous runner in tests.
run_in_background: Callable[..., None] = lambda fn, *args: threading.Thread(target=fn, args=args, daemon=True).start()
sleep: Callable[[float], None] = time.sleep


# --- Text ---------------------------------------------------------------------------


def _who(event: SosEvent) -> str:
    name = event.passenger_name or "A RideSaathi user"
    return f"{name} ({event.passenger_phone})" if event.passenger_phone else name


def track_url(event: SosEvent) -> str:
    """The public live-map link, when this app has a public address."""
    base = get_settings().callback_base_url
    return f"{base}{event.track_path}" if base and event.track_path else ""


def alert_text(event: SosEvent) -> str:
    test = "[TEST] " if event.trigger == "test" else ""
    live = track_url(event)
    if live:
        where = f"Live location: {live}"
    elif event.share_url:
        where = f"Their location: {event.share_url}"
    else:
        where = "Their location isn't available yet."
    return f"{test}RideSaathi SOS: {_who(event)} feels unsafe during a ride. {where} Please call them now."


def safe_text(event: SosEvent) -> str:
    test = "[TEST] " if event.trigger == "test" else ""
    return f"{test}RideSaathi: {_who(event)} has marked themselves safe. No action is needed now."


# --- Call script ---------------------------------------------------------------------

# Twilio text-to-speech voices per language.
VOICES: dict[str, tuple[str, str]] = {
    "en": ("en-IN", "Google.en-IN-Standard-A"),
    "hi": ("hi-IN", "Google.hi-IN-Standard-A"),
    "kn": ("kn-IN", "Google.kn-IN-Standard-A"),
    "ta": ("ta-IN", "Google.ta-IN-Standard-A"),
    "te": ("te-IN", "Google.te-IN-Standard-A"),
    "bn": ("bn-IN", "Google.bn-IN-Standard-A"),
}

SCRIPT: dict[str, dict[str, str]] = {
    "en": {
        "who": "{name}, phone number {digits},",
        "test": "This is a test alert. ",
        "alert": (
            "This is an urgent safety alert from RideSaathi. {who} feels unsafe during "
            "a ride and is sharing their live location with you. The location link has been sent to you by SMS "
            "and WhatsApp. Please check on them now."
        ),
        "press1": "Press 1 to confirm you got this message.",
        "thanks": "Thank you. Please check on them now.",
        "bye": "We did not get your confirmation. Please check your messages.",
    },
    "hi": {
        "who": "{name}, फ़ोन नंबर {digits},",
        "test": "यह एक टेस्ट अलर्ट है। ",
        "alert": (
            "यह RideSaathi की ओर से एक ज़रूरी सुरक्षा अलर्ट है। {who} सफ़र के दौरान असुरक्षित "
            "महसूस कर रहे हैं और अपनी लाइव लोकेशन आपके साथ शेयर कर रहे हैं। लोकेशन का लिंक आपको SMS और WhatsApp पर "
            "भेजा गया है। कृपया अभी उनसे संपर्क करें।"
        ),
        "press1": "यह संदेश मिलने की पुष्टि के लिए 1 दबाएँ।",
        "thanks": "धन्यवाद। कृपया अभी उनसे संपर्क करें।",
        "bye": "हमें आपकी पुष्टि नहीं मिली। कृपया अपने संदेश देखें।",
    },
    "kn": {
        "who": "{name}, ಫೋನ್ ಸಂಖ್ಯೆ {digits},",
        "test": "ಇದು ಪರೀಕ್ಷಾ ಎಚ್ಚರಿಕೆ. ",
        "alert": (
            "ಇದು RideSaathi ಯಿಂದ ತುರ್ತು ಸುರಕ್ಷತಾ ಎಚ್ಚರಿಕೆ. {who} ಪ್ರಯಾಣದ ವೇಳೆ ಅಸುರಕ್ಷಿತ "
            "ಅನುಭವಿಸುತ್ತಿದ್ದಾರೆ ಮತ್ತು ತಮ್ಮ ಲೈವ್ ಸ್ಥಳವನ್ನು ನಿಮ್ಮೊಂದಿಗೆ ಹಂಚಿಕೊಳ್ಳುತ್ತಿದ್ದಾರೆ. ಸ್ಥಳದ ಲಿಂಕ್ ಅನ್ನು SMS ಮತ್ತು "
            "WhatsApp ಮೂಲಕ ಕಳುಹಿಸಲಾಗಿದೆ. ದಯವಿಟ್ಟು ಈಗಲೇ ಅವರನ್ನು ಸಂಪರ್ಕಿಸಿ."
        ),
        "press1": "ಈ ಸಂದೇಶ ತಲುಪಿದೆ ಎಂದು ದೃಢೀಕರಿಸಲು 1 ಒತ್ತಿ.",
        "thanks": "ಧನ್ಯವಾದಗಳು. ದಯವಿಟ್ಟು ಈಗಲೇ ಅವರನ್ನು ಸಂಪರ್ಕಿಸಿ.",
        "bye": "ನಿಮ್ಮ ದೃಢೀಕರಣ ಸಿಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ನಿಮ್ಮ ಸಂದೇಶಗಳನ್ನು ನೋಡಿ.",
    },
    "ta": {
        "who": "{name}, தொலைபேசி எண் {digits},",
        "test": "இது ஒரு சோதனை எச்சரிக்கை. ",
        "alert": (
            "இது RideSaathi யிலிருந்து ஒரு அவசர பாதுகாப்பு எச்சரிக்கை. {who} பயணத்தின்போது "
            "பாதுகாப்பற்றதாக உணர்கிறார், தன் நேரடி இருப்பிடத்தை உங்களுடன் பகிர்கிறார். இருப்பிட இணைப்பு உங்களுக்கு SMS "
            "மற்றும் WhatsApp மூலம் அனுப்பப்பட்டுள்ளது. தயவுசெய்து இப்போதே அவரைத் தொடர்புகொள்ளுங்கள்."
        ),
        "press1": "இந்தச் செய்தி கிடைத்ததை உறுதிப்படுத்த 1 ஐ அழுத்துங்கள்.",
        "thanks": "நன்றி. தயவுசெய்து இப்போதே அவரைத் தொடர்புகொள்ளுங்கள்.",
        "bye": "உங்கள் உறுதிப்படுத்தல் கிடைக்கவில்லை. உங்கள் செய்திகளைப் பாருங்கள்.",
    },
    "te": {
        "who": "{name}, ఫోన్ నంబర్ {digits},",
        "test": "ఇది టెస్ట్ అలర్ట్. ",
        "alert": (
            "ఇది RideSaathi నుండి అత్యవసర భద్రతా హెచ్చరిక. {who} ప్రయాణంలో అసురక్షితంగా "
            "భావిస్తున్నారు, తమ లైవ్ లొకేషన్‌ను మీతో పంచుకుంటున్నారు. లొకేషన్ లింక్ మీకు SMS మరియు WhatsApp ద్వారా "
            "పంపబడింది. దయచేసి ఇప్పుడే వారిని సంప్రదించండి."
        ),
        "press1": "ఈ సందేశం అందిందని నిర్ధారించడానికి 1 నొక్కండి.",
        "thanks": "ధన్యవాదాలు. దయచేసి ఇప్పుడే వారిని సంప్రదించండి.",
        "bye": "మీ నిర్ధారణ అందలేదు. దయచేసి మీ సందేశాలు చూడండి.",
    },
    "bn": {
        "who": "{name}, ফোন নম্বর {digits},",
        "test": "এটি একটি টেস্ট সতর্কবার্তা। ",
        "alert": (
            "এটি RideSaathi থেকে একটি জরুরি নিরাপত্তা সতর্কবার্তা। {who} যাত্রার সময় অনিরাপদ "
            "বোধ করছেন এবং তাঁর লাইভ লোকেশন আপনার সাথে শেয়ার করছেন। লোকেশনের লিংক আপনাকে SMS ও WhatsApp-এ পাঠানো "
            "হয়েছে। দয়া করে এখনই তাঁর সাথে যোগাযোগ করুন।"
        ),
        "press1": "এই বার্তা পেয়েছেন নিশ্চিত করতে 1 টিপুন।",
        "thanks": "ধন্যবাদ। দয়া করে এখনই তাঁর সাথে যোগাযোগ করুন।",
        "bye": "আপনার নিশ্চিতকরণ পাইনি। দয়া করে আপনার বার্তা দেখুন।",
    },
}


def spoken_digits(phone: str) -> str:
    """+919876543210 → "9 8 7 6 5, 4 3 2 1 0" (Indian numbers without +91, so it's read as dialled)."""
    digits = phone[3:] if phone.startswith("+91") else phone.lstrip("+")
    if len(digits) == 10:
        return f"{' '.join(digits[:5])}, {' '.join(digits[5:])}"
    return " ".join(digits)


def _say(lang: str, key: str, **fmt: str) -> str:
    language, voice = VOICES.get(lang, VOICES["en"])
    text = SCRIPT.get(lang, SCRIPT["en"])[key].format(**fmt)
    return f'<Say language="{language}" voice="{voice}">{escape(text)}</Say>'


def call_twiml(event: SosEvent, gather_url: str | None) -> str:
    """The alert in the passenger's language, then in English (twice in English for English speakers),
    then "press 1" when Twilio can report the key press back to us."""
    lang = event.passenger_lang if event.passenger_lang in SCRIPT else "en"
    name = event.passenger_name or "A RideSaathi user"

    def message(lang_: str) -> str:
        lines = SCRIPT.get(lang_, SCRIPT["en"])
        # "Aniket, phone number 9 8 7…," or just "Aniket" when there is no number.
        who = lines["who"].format(name=name, digits=spoken_digits(event.passenger_phone)) if event.passenger_phone else name
        intro = _say(lang_, "test") if event.trigger == "test" else ""
        return intro + _say(lang_, "alert", who=who)

    parts = [message(lang), '<Pause length="1"/>', message("en")]
    if gather_url:
        press = _say(lang, "press1") + (_say("en", "press1") if lang != "en" else "")
        parts.append(f'<Gather numDigits="1" timeout="8" action="{escape(gather_url)}" method="POST">{press}</Gather>')
        parts.append(_say(lang, "bye"))
    return "<Response>" + "".join(parts) + "</Response>"


def gather_reply_twiml(lang: str, confirmed: bool) -> str:
    lang = lang if lang in SCRIPT else "en"
    return "<Response>" + _say(lang, "thanks" if confirmed else "bye") + "</Response>"


# --- Sending -------------------------------------------------------------------------


def _record(db, event: SosEvent, *, purpose: str, channel: str, index: int, contact: dict, status: str,
            attempt: int = 1, sid: str = "") -> SosDelivery:
    delivery = SosDelivery(
        sos_id=event.id,
        purpose=purpose,
        channel=channel,
        contact_index=index,
        contact_name=contact.get("name", ""),
        phone=contact["phone"],
        attempt=attempt,
        status=status,
        provider_sid=sid,
    )
    db.add(delivery)
    db.commit()
    return delivery


# --- Overall status of an alert -------------------------------------------------------

DELIVERED = {"delivered", "read"}
# Accepted by Twilio or still ringing: may yet reach the contact.
IN_FLIGHT = {"sent", "queued", "accepted", "sending", "ringing", "in-progress"}
# Did not reach the contact.
NOT_REACHED = {"failed", "undelivered", "no-answer", "busy", "canceled"}


def alert_summary(event: SosEvent, deliveries: list[SosDelivery]) -> str:
    """One word for the whole alert, from every message and call about it.

    no_contact · sending · simulated · sent · delivered · confirmed · failed ("failed" means
    nothing has reached anyone: every text failed and every call so far failed or went
    unanswered, so the passenger must be told to get help another way).
    """
    if not event.contacts:
        return "no_contact"
    alerts = [d for d in deliveries if d.purpose == "alert"]
    if any(d.confirmed for d in alerts):
        return "confirmed"
    if any(d.status in DELIVERED or (d.channel == "call" and d.status == "completed") for d in alerts):
        return "delivered"
    if alerts and all(d.status == "simulated" for d in alerts):
        return "simulated"
    texts = [d for d in alerts if d.channel != "call"]
    calls = [d for d in alerts if d.channel == "call"]
    all_texts_tried = len(texts) >= 2 * len(event.contacts)
    if all_texts_tried and calls and all(d.status in NOT_REACHED for d in alerts):
        return "failed"
    if any(d.status in IN_FLIGHT for d in alerts):
        return "sent"
    return "sending"


# Texts and calls update the same alert from two threads; one at a time, so a
# thread reading older data can't overwrite a newer summary ("confirmed" → "sending").
_summary_lock = threading.Lock()


def _refresh_summary(db, sos_id: str) -> None:
    with _summary_lock:
        db.commit()  # End this session's read snapshot, so the other thread's latest writes are seen.
        db.expire_all()
        event = db.get(SosEvent, sos_id)
        if event is None:
            return
        deliveries = list(db.scalars(select(SosDelivery).where(SosDelivery.sos_id == sos_id)))
        summary = alert_summary(event, deliveries)
        if summary != event.delivery:
            event.delivery = summary
            db.commit()
            logger.info("SOS %s delivery: %s", sos_id, summary)


def _send_texts(sos_id: str, purpose: str) -> None:
    s = get_settings()
    pending: list[tuple[str, str]] = []  # (delivery id, Twilio sid) to follow
    with SessionLocal() as db:
        event = db.get(SosEvent, sos_id)
        if event is None:
            return
        body = alert_text(event) if purpose == "alert" else safe_text(event)
        # After a restart, texts already sent are not sent again; those still on their way are followed.
        done = {(d.contact_index, d.channel): d for d in _deliveries(db, sos_id, purpose) if d.channel != "call"}
        for d in done.values():
            if d.provider_sid and d.status not in messaging.FINAL_MESSAGE_STATES and d.status != "simulated":
                pending.append((d.id, d.provider_sid))
        for index, contact in enumerate(event.contacts or []):
            for channel, send in (("sms", messaging.send_sms_tracked), ("whatsapp", messaging.send_whatsapp_tracked)):
                if (index, channel) in done:
                    continue
                status, sid = send(contact["phone"], body, s)
                delivery = _record(db, event, purpose=purpose, channel=channel, index=index, contact=contact,
                                   status=status, sid=sid)
                if status == "sent" and sid:
                    pending.append((delivery.id, sid))
        _refresh_summary(db, sos_id)
    _follow_messages(sos_id, pending, s)


def _follow_messages(sos_id: str, pending: list[tuple[str, str]], s: Settings) -> None:
    """Ask Twilio how each message is doing (delivered, read, undelivered…) until it is final."""
    waited = 0.0
    while pending and waited < s.message_max_wait_seconds:
        sleep(s.message_poll_seconds)
        waited += s.message_poll_seconds
        still: list[tuple[str, str]] = []
        with SessionLocal() as db:
            changed = False
            for delivery_id, sid in pending:
                status = messaging.message_status(sid, s)
                delivery = db.get(SosDelivery, delivery_id)
                if status and delivery is not None and status != delivery.status:
                    delivery.status = status
                    changed = True
                if status not in messaging.FINAL_MESSAGE_STATES:
                    still.append((delivery_id, sid))
            if changed:
                db.commit()
                _refresh_summary(db, sos_id)
        pending = still


def _deliveries(db, sos_id: str, purpose: str) -> list[SosDelivery]:
    return list(db.scalars(select(SosDelivery).where(SosDelivery.sos_id == sos_id, SosDelivery.purpose == purpose)))


def _cancelled(sos_id: str) -> bool:
    with SessionLocal() as db:
        event = db.get(SosEvent, sos_id)
        return event is None or event.cancelled_at is not None


def _call_once(sos_id: str, index: int, contact: dict, attempt: int, caller_id: str, s: Settings) -> str:
    """One call. Returns "confirmed", "unconfirmed", "simulated" or "cancelled"."""
    with SessionLocal() as db:
        event = db.get(SosEvent, sos_id)
        delivery = _record(db, event, purpose="alert", channel="call", index=index, contact=contact,
                           status="queued", attempt=attempt)
        base = s.callback_base_url
        gather_url = f"{base}/api/sos/calls/{delivery.id}/gather" if base else None
        status, sid = messaging.start_call(contact["phone"], call_twiml(event, gather_url), caller_id, s)
        delivery.status, delivery.provider_sid = status, sid
        db.commit()
        _refresh_summary(db, sos_id)
        delivery_id = delivery.id
    if status != "sent":
        return "simulated" if status == "simulated" else "unconfirmed"
    return _follow_call(sos_id, delivery_id, sid, bool(gather_url), s)


def _follow_call(sos_id: str, delivery_id: str, sid: str, can_confirm: bool, s: Settings) -> str:
    """Watch one call until it ends. Returns "confirmed", "unconfirmed" or "cancelled"."""
    waited = 0.0
    last = "queued"
    while waited < s.call_max_wait_seconds:
        sleep(s.call_poll_seconds)
        waited += s.call_poll_seconds
        with SessionLocal() as db:
            delivery = db.get(SosDelivery, delivery_id)
            event = db.get(SosEvent, sos_id)
            if event.cancelled_at is not None:
                messaging.end_call(sid, s)
                delivery.status = "canceled"
                db.commit()
                return "cancelled"
            if delivery.confirmed:
                return "confirmed"
            current = messaging.call_status(sid, s) or last
            if current != last:
                delivery.status = last = current
                db.commit()
                _refresh_summary(db, sos_id)
            if current in messaging.FINAL_CALL_STATES:
                # Without a public address Twilio can't report the key press: an answered call is the best we know.
                if current == "completed" and not can_confirm:
                    delivery.confirmed = True
                    db.commit()
                    _refresh_summary(db, sos_id)
                    return "confirmed"
                return "confirmed" if delivery.confirmed else "unconfirmed"
    return "unconfirmed"


def _call_contacts(sos_id: str) -> None:
    s = get_settings()
    with SessionLocal() as db:
        event = db.get(SosEvent, sos_id)
        if event is None:
            return
        contacts = list(event.contacts or [])
        passenger_phone = event.passenger_phone
    # Show the passenger's own number when Twilio allows it, so the contact sees who it's about.
    caller_id = passenger_phone if messaging.is_verified_caller_id(passenger_phone, s) else s.voice_from

    # After a restart: calls already made are not repeated, and a call that was still ringing is watched again.
    with SessionLocal() as db:
        made = {(d.contact_index, d.attempt): (d.id, d.status, d.provider_sid, d.confirmed)
                for d in _deliveries(db, sos_id, "alert") if d.channel == "call"}
    if any(confirmed for *_, confirmed in made.values()):
        return

    for index, contact in enumerate(contacts):
        for attempt in (1, 2):
            if (index, attempt) in made:
                delivery_id, status, sid, _ = made[(index, attempt)]
                if status == "simulated":
                    break
                if not sid or status in messaging.FINAL_CALL_STATES:
                    continue
                outcome = _follow_call(sos_id, delivery_id, sid, bool(s.callback_base_url), s)
            else:
                if attempt == 2:
                    sleep(s.call_retry_delay_seconds)
                if _cancelled(sos_id):
                    return
                outcome = _call_once(sos_id, index, contact, attempt, caller_id, s)
            logger.info("SOS %s call to contact %d (%s) attempt %d: %s",
                        sos_id, index + 1, mask_phone(contact["phone"]), attempt, outcome)
            if outcome in ("confirmed", "cancelled"):
                return
            if outcome == "simulated":
                break  # No calls are really made: one logged call per contact is enough.


def _alert(sos_id: str) -> None:
    calls = threading.Thread(target=_call_contacts, args=(sos_id,), daemon=True)
    calls.start()
    _send_texts(sos_id, "alert")
    calls.join()


def dispatch_alert(event: SosEvent) -> None:
    """Message and call the contacts in the background."""
    if event.contacts:
        run_in_background(_alert, event.id)


def dispatch_safe(event: SosEvent) -> None:
    """Tell every contact the passenger is safe (no call)."""
    if event.contacts:
        run_in_background(_send_texts, event.id, "safe")


# An alert raised this long ago is not picked up again after a restart (its contacts have
# long been called, or the passenger has moved on).
RESUME_WINDOW = timedelta(minutes=30)


def resume_open_alerts() -> int:
    """Carry on alerts a restart interrupted (a redeploy, a crash, a free host going to sleep).

    Messages and calls run in background threads, which die with the server. Every message and
    call is saved as it happens, so each open alert continues from where it stopped: texts not
    yet sent are sent, calls still ringing are watched, and calling goes on with the next contact.
    Returns how many alerts were picked up.
    """
    since = datetime.now(timezone.utc) - RESUME_WINDOW
    picked: list[tuple[str, str]] = []
    with SessionLocal() as db:
        recent = db.scalars(select(SosEvent).order_by(SosEvent.created_at.desc()).limit(100))
        for event in recent:
            created = event.created_at if event.created_at.tzinfo else event.created_at.replace(tzinfo=timezone.utc)
            if created < since or not event.contacts:
                continue
            if event.cancelled_at is None:
                if event.delivery != "confirmed":
                    picked.append((event.id, "alert"))
            elif len(_deliveries(db, event.id, "safe")) < 2 * len(event.contacts):
                picked.append((event.id, "safe"))
    for sos_id, purpose in picked:
        logger.info("SOS %s: resuming %s messages after a restart", sos_id, purpose)
        if purpose == "alert":
            run_in_background(_alert, sos_id)
        else:
            run_in_background(_send_texts, sos_id, "safe")
    return len(picked)


def record_key_press(db, delivery_id: str, digits: str) -> tuple[str, bool] | None:
    """Twilio reported a key press during an SOS call. Returns (language, confirmed), or None if unknown."""
    delivery = db.get(SosDelivery, delivery_id)
    if delivery is None or delivery.channel != "call":
        return None
    confirmed = digits.strip() == "1"
    if confirmed:
        delivery.confirmed = True
        delivery.status = "confirmed"
        delivery.updated_at = datetime.now(timezone.utc)
        db.commit()
        _refresh_summary(db, delivery.sos_id)
    return delivery.event.passenger_lang, confirmed
