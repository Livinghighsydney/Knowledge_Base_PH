"""System view — HTTP layer for health & version. Delegates to the controller."""
from fastapi import APIRouter

from app.controllers import system_controller
from app.core.logging import get_logger

logger = get_logger(__name__)
router = APIRouter(tags=["system"])


@router.get("/health")
async def health() -> dict:
    logger.debug("GET /health")
    return await system_controller.get_health()


@router.get("/version")
async def version() -> dict:
    logger.debug("GET /version")
    return system_controller.get_version()
