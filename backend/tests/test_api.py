import pytest

from app.main import app
from app.services import text_analysis as ta
from app.services.translation import get_translation_service
from app.services.translation.base import TranslationResult
from tests.conftest import DEVICE


@pytest.fixture()
def fake_translations():
    """Free-form translation without a key: each test lists the translations it needs."""
    table: dict[str, str] = {}

    class FakeTranslator:
        async def translate(self, req):
            out = table[req.text]
            return TranslationResult(out, req.source_lang, req.target_lang, "fake", 0.95,
                                     amounts=ta.extract_amounts(out))

    app.dependency_overrides[get_translation_service] = lambda: FakeTranslator()
    yield table
    app.dependency_overrides.pop(get_translation_service, None)


def test_health_and_status_without_keys(client):
    assert client.get("/api/health").json() == {"status": "ok"}
    status = client.get("/api/status").json()
    assert status["llm_enabled"] is False
    assert status["translation_provider"] == "offline"
    assert any("key not set" in n for n in status["notices"])


def test_device_header_required(client):
    assert client.get("/api/rides").status_code == 400


def test_locale_picks_city_language(client):
    r = client.get("/api/locale", params={"lat": 12.93, "lng": 77.62}).json()
    assert r["city"] == "Bengaluru" and r["driver_lang"] == "kn"
    far = client.get("/api/locale", params={"lat": 51.5, "lng": -0.12}).json()
    assert far["driver_lang"] is None


def test_quick_phrases(client):
    phrases = client.get("/api/phrases", params={"passenger": "hi", "driver": "ta"}).json()
    assert [p["key"] for p in phrases][0] == "stop_here"
    assert phrases[0]["text"] == "அண்ணா, இங்கே நிறுத்துங்கள்."


def test_destination_offline_keeps_landmark(client):
    r = client.post(
        "/api/translate",
        json={
            "text": "Mujhe Koramangala Forum Mall ke paas jaana hai.",
            "source_lang": "hi",
            "target_lang": "kn",
            "context": "destination",
        },
    ).json()
    assert r["translation"] == "ಅಣ್ಣ, Koramangala Forum Mall ಹತ್ತಿರ ಹೋಗಿ."
    assert r["landmarks"] == ["Koramangala Forum Mall"]


def test_freeform_without_key_reports_key_not_set(client):
    r = client.post(
        "/api/translate",
        json={"text": "Traffic is very heavy today", "source_lang": "en", "target_lang": "kn"},
    ).json()
    assert r["translation"] is None
    assert r["provider"] == "none"
    assert "key not set" in r["notice"]


def test_quick_phrase_stop_ends_ride(client, ride):
    r = client.post(
        f"/api/rides/{ride['id']}/messages",
        json={"speaker": "passenger", "kind": "quick_phrase", "phrase_key": "stop_here"},
        headers=DEVICE,
    ).json()
    assert r["message"]["translation"] == "ಅಣ್ಣ, ಇಲ್ಲೇ ನಿಲ್ಲಿಸಿ."
    assert r["speak_lang"] == "kn"
    assert r["ride_ended"] is True
    again = client.post(
        f"/api/rides/{ride['id']}/messages",
        json={"speaker": "passenger", "kind": "quick_phrase", "phrase_key": "go_slowly"},
        headers=DEVICE,
    )
    assert again.status_code == 409


def test_safe_word_triggers_silent_sos(client, ride):
    r = client.post(
        f"/api/rides/{ride['id']}/messages",
        json={"speaker": "passenger", "text": "blue umbrella", "lat": 12.97, "lng": 77.59},
        headers=DEVICE,
    ).json()
    assert r["sos_triggered"] is True
    assert r["message"] is None and r["speak_text"] is None
    log = client.get("/api/sos", headers=DEVICE).json()
    assert len(log) == 1
    assert r["sos_id"] == log[0]["id"]
    assert log[0]["trigger"] == "safe_word"
    assert log[0]["share_url"].startswith("https://maps.google.com/?q=12.97")
    assert log[0]["contact_name"] == "Asha"
    detail = client.get(f"/api/rides/{ride['id']}", headers=DEVICE).json()
    assert detail["messages"] == []


def test_unclear_speech_offers_repeat(client, ride):
    r = client.post(
        f"/api/rides/{ride['id']}/messages",
        json={"speaker": "driver", "text": "", "lang": "kn"},
        headers=DEVICE,
    ).json()
    assert r["message"]["unclear"] is True
    assert r["repeat_prompt"] == "ಅಣ್ಣ, ಇನ್ನೊಮ್ಮೆ ಹೇಳಿ."


def test_speaker_identified_by_script(client, ride):
    # Recogniser claimed passenger, but the sentence is in Kannada script.
    r = client.post(
        f"/api/rides/{ride['id']}/messages",
        json={"speaker": "passenger", "text": "ಅಣ್ಣ, ಇಲ್ಲೇ ನಿಲ್ಲಿಸಿ."},
        headers=DEVICE,
    ).json()
    assert r["message"]["speaker"] == "driver"
    assert r["message"]["translation"] == "भैया, यहीं रोक दीजिए।"


def test_amount_confirmation_and_summary(client, ride, fake_translations):
    fake_translations["ಸರಿ. ₹250 ಆಯ್ತು."] = "ठीक है। ₹250 हुए।"
    r = client.post(
        f"/api/rides/{ride['id']}/messages",
        json={"speaker": "driver", "lang": "kn", "text": "ಸರಿ. ₹250 ಆಯ್ತು."},
        headers=DEVICE,
    ).json()
    msg = r["message"]
    assert msg["amounts"] == [250.0]
    confirmed = client.post(
        f"/api/rides/{ride['id']}/messages/{msg['id']}/amount", json={"confirmed": True}, headers=DEVICE
    ).json()
    assert confirmed["amount_confirmed"] is True
    summary = client.get(f"/api/rides/{ride['id']}/summary", headers=DEVICE).json()
    assert len(summary["learned_phrases"]) == 3


def test_rides_are_private_per_device(client, ride):
    other = {"X-Device-Id": "someone-else-999"}
    assert client.get(f"/api/rides/{ride['id']}", headers=other).status_code == 404


def test_navigation_route_translated(client):
    route = client.get("/api/navigation/route", params={"driver": "kn", "passenger": "hi"}).json()
    assert route["steps"][1]["driver_text"] == "ಮುಂದೆ ಬಲಕ್ಕೆ ತಿರುಗಿ."
    assert route["announce_ahead_m"] == 100


def test_resume_undoes_stop_here(client, ride):
    client.post(
        f"/api/rides/{ride['id']}/messages",
        json={"speaker": "passenger", "kind": "quick_phrase", "phrase_key": "stop_here"},
        headers=DEVICE,
    )
    r = client.post(f"/api/rides/{ride['id']}/resume", headers=DEVICE)
    assert r.status_code == 200
    assert r.json()["status"] == "active" and r.json()["ended_at"] is None
    ok = client.post(
        f"/api/rides/{ride['id']}/messages",
        json={"speaker": "passenger", "kind": "quick_phrase", "phrase_key": "go_slowly"},
        headers=DEVICE,
    )
    assert ok.status_code == 200


def test_safe_word_during_driver_turn_still_triggers_sos(client, ride):
    r = client.post(
        f"/api/rides/{ride['id']}/messages",
        json={"speaker": "driver", "text": "blue umbrella", "lang": "kn"},
        headers=DEVICE,
    ).json()
    assert r["sos_triggered"] is True
    assert r["message"] is None


def test_spoken_safe_word_variant_triggers_sos(client, profile):
    body = {**profile, "safe_word_variants": ["ब्लू अम्ब्रेला", "  "]}
    body.pop("device_id", None)
    saved = client.put("/api/profile", json=body, headers=DEVICE).json()
    assert saved["safe_word_variants"] == ["ब्लू अम्ब्रेला"]
    assert saved["speak_to_driver"] is False
    ride = client.post("/api/rides", json={"passenger_lang": "hi", "driver_lang": "kn"}, headers=DEVICE).json()
    r = client.post(
        f"/api/rides/{ride['id']}/messages",
        json={"speaker": "passenger", "text": "भैया ब्लू अम्ब्रेला", "lang": "hi"},
        headers=DEVICE,
    ).json()
    assert r["sos_triggered"] is True


def test_test_sos_is_logged(client, profile):
    r = client.post("/api/sos", json={"trigger": "test"}, headers=DEVICE)
    assert r.status_code == 201
    assert r.json()["trigger"] == "test"



def test_concurrent_first_profile_saves_do_not_fail(client):
    """A save that lost the insert race for a new device updates the row instead of failing."""
    from app.db.models import Profile
    from app.db.session import SessionLocal
    from app.schemas import ProfileIn
    from app.services.profiles import upsert_profile

    first, second = SessionLocal(), SessionLocal()
    try:
        upsert_profile(first, "race", ProfileIn(passenger_lang="hi", driver_lang="kn"))
        # The second request looked before the first committed, so it believes there is no row.
        real_get = second.get
        calls = {"n": 0}

        def stale_get(model, key, *a, **kw):
            calls["n"] += 1
            return None if calls["n"] == 1 else real_get(model, key, *a, **kw)

        second.get = stale_get  # type: ignore[method-assign]
        saved = upsert_profile(second, "race", ProfileIn(passenger_lang="ta", driver_lang="kn"))
        assert saved.passenger_lang == "ta"
        assert real_get(Profile, "race").passenger_lang == "ta"
    finally:
        first.close()
        second.close()



def test_sos_live_location_and_cancel(client, profile):
    sos = client.post("/api/sos", json={"trigger": "long_press", "lat": 12.9, "lng": 77.5}, headers=DEVICE).json()
    moved = client.post(f"/api/sos/{sos['id']}/location", json={"lat": 12.95, "lng": 77.6}, headers=DEVICE)
    assert moved.status_code == 200
    assert moved.json()["share_url"] == "https://maps.google.com/?q=12.950000,77.600000"
    assert moved.json()["location_updated_at"] is not None
    cancelled = client.post(f"/api/sos/{sos['id']}/cancel", headers=DEVICE).json()
    assert cancelled["cancelled_at"] is not None
    late = client.post(f"/api/sos/{sos['id']}/location", json={"lat": 1, "lng": 1}, headers=DEVICE)
    assert late.status_code == 409
    other = client.post(f"/api/sos/{sos['id']}/cancel", headers={"X-Device-Id": "someone-else-123"})
    assert other.status_code == 404


def test_delete_ride_and_clear_history(client, ride):
    client.post(
        f"/api/rides/{ride['id']}/messages",
        json={"speaker": "passenger", "kind": "quick_phrase", "phrase_key": "go_slowly"},
        headers=DEVICE,
    )
    assert client.delete(f"/api/rides/{ride['id']}", headers=DEVICE).status_code == 204
    assert client.get(f"/api/rides/{ride['id']}", headers=DEVICE).status_code == 404
    client.post("/api/rides", json={"passenger_lang": "hi", "driver_lang": "kn"}, headers=DEVICE)
    client.post("/api/rides", json={"passenger_lang": "hi", "driver_lang": "kn"}, headers=DEVICE)
    assert client.delete("/api/rides", headers=DEVICE).status_code == 204
    assert client.get("/api/rides", headers=DEVICE).json() == []


def test_intro_phrase_is_offered_and_not_a_learned_phrase(client, ride):
    phrases = client.get("/api/phrases?passenger=hi&driver=kn").json()
    intro = next(p for p in phrases if p["key"] == "intro")
    assert "ನಮಸ್ಕಾರ" in intro["text"]
    client.post(
        f"/api/rides/{ride['id']}/messages",
        json={"speaker": "passenger", "kind": "quick_phrase", "phrase_key": "intro"},
        headers=DEVICE,
    )
    client.post(f"/api/rides/{ride['id']}/end", headers=DEVICE)
    summary = client.get(f"/api/rides/{ride['id']}/summary", headers=DEVICE).json()
    assert "intro" not in [p["key"] for p in summary["learned_phrases"]]


def test_driver_message_gets_reply_suggestions_and_passenger_message_does_not(client, ride, fake_translations):
    fake_translations.update({"ಇನ್ನೂರ ಐವತ್ತು ರೂಪಾಯಿ ಆಗುತ್ತೆ": "₹250 होगा।", "ठीक है": "ಸರಿ ಅಣ್ಣ."})
    driver = client.post(
        f"/api/rides/{ride['id']}/messages",
        json={"speaker": "driver", "lang": "kn", "text": "ಇನ್ನೂರ ಐವತ್ತು ರೂಪಾಯಿ ಆಗುತ್ತೆ"},
        headers=DEVICE,
    ).json()["message"]
    assert [s["key"] for s in driver["suggestions"]] == ["yes_ok", "too_much", "repeat"]
    passenger = client.post(
        f"/api/rides/{ride['id']}/messages",
        json={"speaker": "passenger", "lang": "hi", "text": "ठीक है"},
        headers=DEVICE,
    ).json()["message"]
    assert passenger["suggestions"] == []
    # Suggestions survive a reload.
    detail = client.get(f"/api/rides/{ride['id']}", headers=DEVICE).json()
    assert detail["messages"][0]["suggestions"][1]["key"] == "too_much"


def test_tapped_reply_is_sent_with_its_ready_translation(client, ride):
    r = client.post(
        f"/api/rides/{ride['id']}/messages",
        json={"speaker": "passenger", "kind": "reply", "text": "नहीं, मॉल के गेट तक चलिए।",
              "translation": "ಇಲ್ಲ ಅಣ್ಣ, ಮಾಲ್ ಗೇಟ್ ವರೆಗೂ ಹೋಗಿ."},
        headers=DEVICE,
    ).json()
    assert r["speak_text"] == "ಇಲ್ಲ ಅಣ್ಣ, ಮಾಲ್ ಗೇಟ್ ವರೆಗೂ ಹೋಗಿ."
    assert r["speak_lang"] == "kn"
    assert r["message"]["provider"] == "suggested"
    assert r["message"]["kind"] == "reply"


def test_overlapping_speech_is_marked_and_offers_repeat(client, ride):
    r = client.post(
        f"/api/rides/{ride['id']}/messages",
        json={"speaker": "passenger", "lang": "hi", "text": "नहीं मॉल के गेट तक चलिए ಸರಿ ಸರಿ"},
        headers=DEVICE,
    ).json()
    m = r["message"]
    assert m["overlapping"] is True
    assert m["original_text"] == "नहीं मॉल के गेट तक चलिए"
    assert m["speaker"] == "passenger" and m["source_lang"] == "hi"
    assert r["repeat_prompt"] == "भैया, फिर से बोलिए।"
    assert m["suggestions"] == []


def test_demo_ride_is_gone(client):
    assert client.get("/api/demo/script").status_code == 404


def test_locale_picks_regional_language_where_no_official_one_fits(client):
    r = client.get("/api/locale", params={"lat": 25.57, "lng": 91.88}).json()
    assert r["city"] == "Shillong" and r["driver_lang"] == "kha"


def test_ride_keeps_typed_language_name(client, profile):
    r = client.post(
        "/api/rides",
        json={"passenger_lang": "xx", "passenger_lang_name": "Lepcha", "driver_lang": "hi"},
        headers=DEVICE,
    )
    assert r.status_code == 201, r.text
    assert r.json()["passenger_lang_name"] == "Lepcha"


def test_english_screens_keeps_spoken_language(client):
    body = {
        "passenger_lang": "hne",
        "driver_lang": "kn",
        "english_screens": True,
        "contact_name": "Asha",
        "contact_phone": "+91 98765 43210",
    }
    saved = client.put("/api/profile", json=body, headers=DEVICE).json()
    assert saved["english_screens"] is True
    assert saved["passenger_lang"] == "hne"


def test_phrase_labels_follow_screen_language(client):
    native = client.get("/api/phrases", params={"passenger": "hi", "driver": "kn"}).json()
    english = client.get("/api/phrases", params={"passenger": "hi", "driver": "kn", "screen": "en"}).json()
    assert english[0]["label"] != native[0]["label"]
    assert english[0]["label"].isascii()
    # What the driver hears and the passenger's own line are unchanged.
    assert english[0]["text"] == native[0]["text"]
    assert english[0]["passenger_text"] == native[0]["passenger_text"]


def test_summary_uses_what_the_passenger_said(client, ride, fake_translations):
    fake_translations["मुझे स्टेशन जाना है"] = "ನಾನು ಸ್ಟೇಷನ್‌ಗೆ ಹೋಗಬೇಕು"
    client.post(
        f"/api/rides/{ride['id']}/messages",
        json={"speaker": "passenger", "lang": "hi", "text": "मुझे स्टेशन जाना है"},
        headers=DEVICE,
    )
    summary = client.get(f"/api/rides/{ride['id']}/summary", headers=DEVICE).json()
    first = summary["learned_phrases"][0]
    assert first["passenger_text"] == "मुझे स्टेशन जाना है"
    assert first["driver_text"] == "ನಾನು ಸ್ಟೇಷನ್‌ಗೆ ಹೋಗಬೇಕು"
    assert len(summary["learned_phrases"]) == 3


def test_summary_drops_phrases_the_passenger_now_says_themselves(client, ride, fake_translations):
    # Ride 1: the passenger needs "stop here" translated.
    client.post(
        f"/api/rides/{ride['id']}/messages",
        json={"speaker": "passenger", "kind": "quick_phrase", "phrase_key": "stop_here"},
        headers=DEVICE,
    )
    first = client.get(f"/api/rides/{ride['id']}/summary", headers=DEVICE).json()
    assert first["learned_phrases"][0]["key"] == "stop_here"
    assert first["known_phrases"] == []

    # Ride 2: on their own turn, the passenger says it in Kannada.
    fake_translations["ಇಲ್ಲೇ ನಿಲ್ಲಿಸಿ"] = "यहीं रोकिए"
    ride2 = client.post("/api/rides", json={"passenger_lang": "hi", "driver_lang": "kn"}, headers=DEVICE).json()
    client.post(
        f"/api/rides/{ride2['id']}/messages",
        json={"speaker": "passenger", "text": "ಇಲ್ಲೇ ನಿಲ್ಲಿಸಿ"},
        headers=DEVICE,
    )
    second = client.get(f"/api/rides/{ride2['id']}/summary", headers=DEVICE).json()
    assert "stop_here" not in [p["key"] for p in second["learned_phrases"]]
    assert [p["key"] for p in second["known_phrases"]] == ["stop_here"]
    assert len(second["learned_phrases"]) == 3


def test_summary_ranks_lines_needed_on_earlier_rides(client, ride, fake_translations):
    fake_translations["मुझे स्टेशन जाना है"] = "ನಾನು ಸ್ಟೇಷನ್‌ಗೆ ಹೋಗಬೇಕು"
    for _ in range(2):
        client.post(
            f"/api/rides/{ride['id']}/messages",
            json={"speaker": "passenger", "lang": "hi", "text": "मुझे स्टेशन जाना है"},
            headers=DEVICE,
        )
    ride2 = client.post("/api/rides", json={"passenger_lang": "hi", "driver_lang": "kn"}, headers=DEVICE).json()
    summary = client.get(f"/api/rides/{ride2['id']}/summary", headers=DEVICE).json()
    assert summary["learned_phrases"][0]["driver_text"] == "ನಾನು ಸ್ಟೇಷನ್‌ಗೆ ಹೋಗಬೇಕು"


def test_regional_speech_is_transcribed_by_gemini(client, monkeypatch):
    import json as _json

    import httpx

    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "gemini_api_key", "g-key")
    seen = []

    async def fake_post(self, url, **kw):
        seen.append(kw["json"])
        out = {"text": "भइया, बिलासपुर जाना हे", "language": "hne"}
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": _json.dumps(out, ensure_ascii=False)}]}}]},
                              request=httpx.Request("POST", url))

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)
    r = client.post("/api/stt", files={"audio": ("clip.wav", b"RIFFfake", "audio/wav")}, data={"lang": "hne"})
    assert r.status_code == 200
    assert r.json() == {"text": "भइया, बिलासपुर जाना हे", "lang": "hne"}
    parts = seen[0]["contents"][0]["parts"]
    assert parts[0]["inline_data"]["mime_type"] == "audio/wav"
    assert "Chhattisgarhi" in parts[1]["text"]
    assert client.get("/api/status").json()["regional_stt_enabled"] is True
