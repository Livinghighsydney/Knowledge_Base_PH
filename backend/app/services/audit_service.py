"""Audit service — the single helper every mutating action calls to log itself.

Keeping this in one place is what makes the "every mutation is audited" rule
easy to honour and hard to forget.
"""
import asyncio
import time
from datetime import datetime, timedelta, timezone

from app.core.logging import get_logger
from app.core.ws import AUDIT_CHANNEL, hub
from app.models.audit_log import AuditLog
from app.models.user import User

logger = get_logger(__name__)

_hooks: list = []


def register_audit_hook(fn) -> None:
    """Register an async callback fired (as a background task) after every audit write."""
    _hooks.append(fn)


async def record_audit(
    *,
    actor_id: int | None,
    action: str,
    entity_type: str,
    entity_id: str | int | None = None,
    before: dict | None = None,
    after: dict | None = None,
) -> AuditLog:
    """Write a single AuditLog row and push it to the live audit feed."""
    entry = await AuditLog.create(
        actor_id=actor_id,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        before=before,
        after=after,
    )
    logger.info(
        "AUDIT actor=%s action=%s entity=%s#%s",
        actor_id, action, entity_type, entity_id,
    )
    await _broadcast(entry, actor_id)
    for fn in _hooks:
        asyncio.create_task(fn(entry))
    asyncio.create_task(_purge_old_entries())
    return entry


AUDIT_RETENTION_DAYS = 7
# The purge used to run a DELETE on every single audit write. Once an hour is
# plenty for a 7-day window and saves a DB round-trip per mutation.
_PURGE_INTERVAL = 3600.0  # seconds
_last_purge_at: float = 0.0


async def _purge_old_entries() -> None:
    """Delete audit rows older than AUDIT_RETENTION_DAYS (throttled to hourly)."""
    global _last_purge_at
    now = time.monotonic()
    if _last_purge_at and now - _last_purge_at < _PURGE_INTERVAL:
        return
    _last_purge_at = now
    cutoff = datetime.now(timezone.utc) - timedelta(days=AUDIT_RETENTION_DAYS)
    try:
        # Tortoise's QuerySet.delete() returns an int row count (not a tuple).
        deleted = await AuditLog.filter(created_at__lt=cutoff).delete()
        if deleted:
            logger.info("Audit purge: removed %d rows older than 7 days", deleted)
    except Exception as exc:  # noqa: BLE001
        logger.warning("Audit purge failed: %s", exc)


async def _broadcast(entry: AuditLog, actor_id: int | None) -> None:
    """Emit a new audit entry to any live dashboard viewers. Best-effort: a
    streaming hiccup must never fail the underlying mutation."""
    try:
        actor = None
        if actor_id is not None:
            user = await User.get_or_none(id=actor_id)
            if user is not None:
                actor = {
                    "id": user.id,
                    "email": user.email,
                    "name": user.display_name,
                    "avatar_url": user.avatar_url,
                }
        await hub.broadcast(
            AUDIT_CHANNEL,
            {
                "type": "audit.created",
                "entry": {
                    "id": entry.id,
                    "action": entry.action,
                    "entity_type": entry.entity_type,
                    "entity_id": entry.entity_id,
                    "before": entry.before,
                    "after": entry.after,
                    "created_at": entry.created_at.isoformat(),
                    "actor": actor,
                },
            },
        )
    except Exception as exc:  # noqa: BLE001
        logger.warning("Audit live-broadcast failed: %s", exc)
