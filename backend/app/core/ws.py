"""Lightweight in-process WebSocket hub.

A tiny pub/sub over WebSocket connections, grouped by a string channel. The
first consumer is the audit-log live feed; conversations can reuse the same hub
later. In-process only (single worker) — fine for the current deployment; swap
the broadcast backend for Redis pub/sub if we ever run multiple workers.
"""
from __future__ import annotations

import asyncio

from fastapi import WebSocket

from app.core.logging import get_logger

logger = get_logger(__name__)


class WSHub:
    def __init__(self) -> None:
        self._channels: dict[str, set[WebSocket]] = {}
        self._lock = asyncio.Lock()

    async def connect(self, channel: str, ws: WebSocket) -> None:
        await ws.accept()
        async with self._lock:
            self._channels.setdefault(channel, set()).add(ws)
        logger.debug("WS connect channel=%s (now %d)", channel, len(self._channels.get(channel, ())))

    async def disconnect(self, channel: str, ws: WebSocket) -> None:
        async with self._lock:
            conns = self._channels.get(channel)
            if conns:
                conns.discard(ws)
                if not conns:
                    self._channels.pop(channel, None)
        logger.debug("WS disconnect channel=%s", channel)

    async def broadcast(self, channel: str, message: dict) -> None:
        """Fan a JSON message out to everyone on a channel. Never raises —
        dead sockets are pruned so a caller (e.g. the audit writer) is safe."""
        async with self._lock:
            targets = list(self._channels.get(channel, ()))
        if not targets:
            return
        dead: list[WebSocket] = []
        for ws in targets:
            try:
                await ws.send_json(message)
            except Exception:  # noqa: BLE001 — a broken client must not break others
                dead.append(ws)
        if dead:
            async with self._lock:
                conns = self._channels.get(channel)
                if conns:
                    for ws in dead:
                        conns.discard(ws)


# Process-wide singleton.
hub = WSHub()

# Channel names.
AUDIT_CHANNEL = "audit"
