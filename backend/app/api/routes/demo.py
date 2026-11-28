"""Demo ride script and mocked navigation route."""

from fastapi import APIRouter

from app.data.demo_script import DEMO_RIDE
from app.data.languages import LANGUAGES
from app.data.mock_route import ANNOUNCE_AHEAD_M, MOCK_ROUTE
from app.data.phrasebook import PHRASES
from app.schemas import LangCode

router = APIRouter(tags=["demo"])


@router.get("/demo/script")
def demo_script() -> dict:
    return DEMO_RIDE


@router.get("/navigation/route")
def navigation_route(driver: LangCode, passenger: LangCode) -> dict:
    """Mock shared route with every turn pre-translated for both people."""
    steps = [
        {
            **step,
            "driver_text": PHRASES[step["maneuver"]][driver],
            "passenger_text": PHRASES[step["maneuver"]][passenger],
        }
        for step in MOCK_ROUTE["steps"]
    ]
    return {
        **MOCK_ROUTE,
        "steps": steps,
        "announce_ahead_m": ANNOUNCE_AHEAD_M,
        "driver_locale": LANGUAGES[driver].speech_locale,
    }
