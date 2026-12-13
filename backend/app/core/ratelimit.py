"""Lightweight in-process rate limiter (brute-force defence).

A fixed-window counter keyed by (bucket, client-IP), exposed as a FastAPI
dependency. Used to throttle the auth endpoints so credential/refresh-token
guessing isn't free.

In-process only (single worker) — same trade-off as the WS hub in core/ws.py.
Move the counter store to Redis if we ever run multiple workers, otherwise each
worker keeps its own tally and the effective limit is (workers x limit).
"""
from __future__ import annotations

import asyncio
import time

from fastapi import HTTPException, Request, status

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)


def client_ip(request: Request) -> str:
    """Best-effort real client IP.

    Behind our nginx reverse proxy `request.client.host` is the proxy itself, so
    we read X-Forwarded-For. nginx (`$proxy_add_x_forwarded_for`) appends the
    true peer to the *end* of the header, so the last hop is the spoof-resistant
    one to key on — a client can prepend fake IPs but can't remove nginx's.
    """
    xff = request.headers.get("x-forwarded-for")
    if xff:
        parts = [p.strip() for p in xff.split(",") if p.strip()]
        if parts:
            return parts[-1]
    return request.client.host if request.client else "unknown"


class RateLimiter:
    """Dependency: allow at most `times` requests per `seconds` per client IP.

    Instantiate once per route (in the decorator) so state persists across
    requests. Raises 429 with a Retry-After header when the window is exceeded.
    """

    def __init__(self, times: int, seconds: int, bucket: str) -> None:
        self.times = times
        self.seconds = seconds
        self.bucket = bucket
        # key -> (window_start_epoch, count)
        self._hits: dict[str, tuple[float, int]] = {}
        self._lock = asyncio.Lock()

    def _prune(self, now: float) -> None:
        """Drop windows that have fully elapsed so the dict can't grow forever."""
        expired = [k for k, (start, _) in self._hits.items() if now - start >= self.seconds]
        for k in expired:
            self._hits.pop(k, None)

    async def check(self, key: str) -> None:
        """Core logic, separated from the HTTP layer for direct unit testing."""
        if not settings.rate_limit_enabled:
            return
        now = time.monotonic()
        async with self._lock:
            self._prune(now)
            start, count = self._hits.get(key, (now, 0))
            if now - start >= self.seconds:  # window rolled over
                start, count = now, 0
            count += 1
            self._hits[key] = (start, count)
            if count > self.times:
                retry_after = max(1, int(self.seconds - (now - start)) + 1)
                logger.warning(
                    "Rate limit hit bucket=%s key=%s (%d/%d)",
                    self.bucket, key, count, self.times,
                )
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many requests. Please slow down and try again shortly.",
                    headers={"Retry-After": str(retry_after)},
                )

    async def __call__(self, request: Request) -> None:
        await self.check(f"{self.bucket}:{client_ip(request)}")
