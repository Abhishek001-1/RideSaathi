"""Simple in-memory rate limits for the endpoints that cost money.

Translation, speech-to-text and the voice spend AI credit; raising an SOS sends texts and places
calls. Without limits, anyone who finds the URL could spend those in a loop.

Each phone (the app's X-Device-Id) has its own allowance, which normal use never comes near.
A looser limit per network address stops someone inventing new device ids; it is high because a
whole venue may share one Wi-Fi address. Counts live in memory: fine for one server process,
and a restart simply starts them afresh.
"""

import re
import threading
import time
from collections import deque
from dataclasses import dataclass

from fastapi import Request
from fastapi.responses import JSONResponse


@dataclass(frozen=True)
class Limit:
    per_device: int
    per_address: int
    window_seconds: float


# (method, path pattern) -> bucket name
_RULES: list[tuple[str, re.Pattern[str], str]] = [
    ("POST", re.compile(r"^/api/translate$"), "ai"),
    ("POST", re.compile(r"^/api/stt$"), "ai"),
    ("POST", re.compile(r"^/api/voice$"), "ai"),
    ("POST", re.compile(r"^/api/guide/understand$"), "ai"),
    ("POST", re.compile(r"^/api/rides/[^/]+/messages(/[^/]+/retranslate)?$"), "ai"),
    ("POST", re.compile(r"^/api/sos$"), "sos"),
]

LIMITS: dict[str, Limit] = {
    # A lively conversation is a few messages a minute, each with a translation and a voice.
    "ai": Limit(per_device=120, per_address=1200, window_seconds=60),
    # Raising again while an alert is open reuses it; only new alerts reach contacts again.
    "sos": Limit(per_device=6, per_address=30, window_seconds=600),
}


class RateLimiter:
    def __init__(self) -> None:
        self._hits: dict[tuple[str, str], deque[float]] = {}
        self._lock = threading.Lock()
        self._last_sweep = time.monotonic()

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()

    def _allow(self, key: tuple[str, str], limit: int, window: float, now: float) -> float:
        """Record a hit. Returns 0 if allowed, else seconds until the oldest hit expires."""
        hits = self._hits.setdefault(key, deque())
        while hits and hits[0] <= now - window:
            hits.popleft()
        if len(hits) >= limit:
            return hits[0] + window - now
        hits.append(now)
        return 0.0

    def check(self, bucket: str, device: str, address: str) -> float:
        limit = LIMITS[bucket]
        now = time.monotonic()
        with self._lock:
            self._sweep(now)
            # Check the address first so a refused request doesn't use up the phone's own allowance.
            wait = self._allow((bucket, "ip:" + address), limit.per_address, limit.window_seconds, now)
            if not wait and device:
                wait = self._allow((bucket, "dev:" + device), limit.per_device, limit.window_seconds, now)
                if wait:  # give the address its hit back
                    self._hits[(bucket, "ip:" + address)].pop()
            return wait

    def _sweep(self, now: float) -> None:
        """Forget keys with no recent hits, so memory stays small."""
        if now - self._last_sweep < 300:
            return
        self._last_sweep = now
        longest = max(limit.window_seconds for limit in LIMITS.values())
        for key in [k for k, hits in self._hits.items() if not hits or hits[-1] <= now - longest]:
            del self._hits[key]


limiter = RateLimiter()


def _bucket(method: str, path: str) -> str | None:
    for rule_method, pattern, bucket in _RULES:
        if method == rule_method and pattern.match(path):
            return bucket
    return None


async def rate_limit_middleware(request: Request, call_next):
    bucket = _bucket(request.method, request.url.path)
    if bucket:
        device = request.headers.get("x-device-id", "")[:64]
        address = request.client.host if request.client else ""
        wait = limiter.check(bucket, device, address)
        if wait:
            seconds = max(1, int(wait + 0.999))
            return JSONResponse(
                status_code=429,
                content={"error": {"code": "rate_limited",
                                   "message": "Too many requests. Please wait a moment and try again."}},
                headers={"Retry-After": str(seconds)},
            )
    return await call_next(request)
