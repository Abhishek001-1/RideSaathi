"""Health, status, languages, locale and quick phrases."""

from fastapi import APIRouter, Query

from app import __version__
from app.api.deps import AppSettings, Translator
from app.data.languages import LANGUAGES
from app.data.phrasebook import PHRASE_LABELS, PHRASES, QUICK_PHRASE_KEYS
from app.schemas import LangCode, LanguageOut, LocaleOut, QuickPhraseOut, StatusOut
from app.services.locale import nearest_city

router = APIRouter(tags=["meta"])


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/status", response_model=StatusOut)
def app_status(settings: AppSettings, translator: Translator) -> StatusOut:
    notices = []
    if not translator.llm_available:
        notices.append("Translation key not set: free-form translation is off. Quick phrases and destination cards still work.")
    if not settings.stt_enabled:
        notices.append("Speech-to-text key not set: using the browser's built-in speech recognition.")
    if not settings.sms_enabled:
        notices.append("SMS key not set: safety messages are only logged.")
    return StatusOut(
        app=settings.app_name,
        version=__version__,
        translation_provider="claude" if translator.llm_available else "offline",
        llm_enabled=translator.llm_available,
        stt_enabled=settings.stt_enabled,
        regional_stt_enabled=settings.regional_stt_enabled,
        notices=notices,
    )


@router.get("/languages", response_model=list[LanguageOut])
def languages() -> list[LanguageOut]:
    return [
        LanguageOut(code=l.code, name=l.name, native=l.native, speech_locale=l.speech_locale, beta=l.beta)
        for l in LANGUAGES.values()
    ]


@router.get("/locale", response_model=LocaleOut)
def locale(lat: float = Query(ge=-90, le=90), lng: float = Query(ge=-180, le=180)) -> LocaleOut:
    city, distance = nearest_city(lat, lng)
    return LocaleOut(
        city=city.name if city else None,
        driver_lang=city.language if city else None,
        distance_km=distance,
    )


@router.get("/phrases", response_model=list[QuickPhraseOut])
def quick_phrases(passenger: LangCode, driver: LangCode, screen: LangCode | None = None) -> list[QuickPhraseOut]:
    """`screen` is the language the buttons are labelled in, when it differs from the passenger's."""
    return [
        QuickPhraseOut(
            key=key,
            label=PHRASE_LABELS[key][screen or passenger],
            text=PHRASES[key][driver],
            passenger_text=PHRASES[key][passenger],
        )
        for key in QUICK_PHRASE_KEYS
    ]
