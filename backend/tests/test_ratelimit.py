"""Rate limits on the endpoints that spend AI credit or contact people."""

from app.core import ratelimit
from app.core.ratelimit import Limit

from .conftest import DEVICE


def test_sos_is_limited_per_phone_with_retry_after(client, monkeypatch):
    monkeypatch.setitem(ratelimit.LIMITS, "sos", Limit(per_device=2, per_address=100, window_seconds=600))
    for _ in range(2):
        assert client.post("/api/sos", json={"trigger": "long_press"}, headers=DEVICE).status_code == 201
    r = client.post("/api/sos", json={"trigger": "long_press"}, headers=DEVICE)
    assert r.status_code == 429
    assert r.json()["error"]["code"] == "rate_limited"
    assert int(r.headers["Retry-After"]) > 0
    # Another phone on the same network still gets through.
    other = {"X-Device-Id": "test-device-0002"}
    assert client.post("/api/sos", json={"trigger": "long_press"}, headers=other).status_code == 201


def test_new_device_ids_do_not_get_round_the_address_limit(client, monkeypatch):
    monkeypatch.setitem(ratelimit.LIMITS, "ai", Limit(per_device=100, per_address=3, window_seconds=60))
    body = {"text": "Stop here", "source_lang": "en", "target_lang": "kn"}
    codes = [
        client.post("/api/translate", json=body, headers={"X-Device-Id": f"made-up-device-{i:04d}"}).status_code
        for i in range(5)
    ]
    assert codes == [200, 200, 200, 429, 429]


def test_unlimited_endpoints_are_not_counted(client, monkeypatch):
    monkeypatch.setitem(ratelimit.LIMITS, "ai", Limit(per_device=1, per_address=1, window_seconds=60))
    for _ in range(5):
        assert client.get("/api/health").status_code == 200
        assert client.get("/api/languages").status_code == 200


def test_hits_expire_after_the_window():
    limiter = ratelimit.RateLimiter()
    original = ratelimit.LIMITS["sos"]
    ratelimit.LIMITS["sos"] = Limit(per_device=1, per_address=10, window_seconds=600)
    try:
        times = iter([1000.0, 1001.0, 1700.0])
        real = ratelimit.time.monotonic
        ratelimit.time.monotonic = lambda: next(times)
        assert limiter.check("sos", "phone-1", "1.2.3.4") == 0
        assert limiter.check("sos", "phone-1", "1.2.3.4") > 0
        assert limiter.check("sos", "phone-1", "1.2.3.4") == 0  # ten minutes later
    finally:
        ratelimit.time.monotonic = real
        ratelimit.LIMITS["sos"] = original
