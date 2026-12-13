"""System controller — business logic for health & version (no HTTP concerns)."""
from tortoise import connections

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)


async def get_health() -> dict:
    """Liveness + DB connectivity check."""
    db_ok = True
    try:
        await connections.get("default").execute_query("SELECT 1")
        logger.debug("Health check: database reachable")
    except Exception as exc:  # noqa: BLE001 — any DB error means unhealthy
        logger.warning("Health check: database unreachable — %s", exc)
        db_ok = False

    return {
        "status": "ok" if db_ok else "degraded",
        "app": settings.app_name,
        "env": settings.environment,
        "database": "connected" if db_ok else "unavailable",
    }


def get_version() -> dict:
    logger.debug("Version requested")
    return {"api_version": "v1", "app": settings.app_name}
