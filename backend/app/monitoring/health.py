import asyncio
from datetime import datetime, timezone

from app.core.config import settings
from app.core.logging import get_logger
from app.services import storage

logger = get_logger(__name__)


async def _check_db() -> dict:
    try:
        from tortoise import connections
        await connections.get("default").execute_query("SELECT 1")
        return {"status": "ok"}
    except Exception as exc:  # noqa: BLE001
        return {"status": "error", "detail": str(exc)}


async def _check_storage() -> dict:
    if not storage.is_s3_deletable():
        return {"status": "unconfigured"}
    try:
        await asyncio.to_thread(
            lambda: storage._make_s3_client().list_objects_v2(
                Bucket=settings.spaces_bucket, MaxKeys=1
            )
        )
        return {"status": "ok"}
    except Exception as exc:  # noqa: BLE001
        return {"status": "error", "detail": str(exc)}


async def _check_wp_sync() -> dict:
    try:
        from app.models.enums import PageSource
        from app.models.page import Page
        latest = await Page.filter(source=PageSource.WORDPRESS).order_by("-updated_at").first()
        if latest is None:
            return {"status": "no_sync_yet"}
        return {"status": "ok", "last_synced": latest.updated_at.isoformat()}
    except Exception as exc:  # noqa: BLE001
        return {"status": "error", "detail": str(exc)}


async def run() -> dict:
    db, store, wp = await asyncio.gather(_check_db(), _check_storage(), _check_wp_sync())
    all_ok = all(c["status"] in ("ok", "unconfigured", "no_sync_yet") for c in (db, store, wp))
    return {
        "status": "ok" if all_ok else "degraded",
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "components": {
            "database": db,
            "storage": store,
            "wordpress_sync": wp,
        },
    }
