from fastapi import APIRouter, Depends

from app.dependencies.auth import require_manager
from app.models.user import User
from app.monitoring import health, metrics

router = APIRouter(tags=["monitoring"])


@router.get("/health")
async def kb_health(_: User = Depends(require_manager)) -> dict:
    """KB system health — DB, storage, WordPress sync."""
    return await health.run()


@router.get("/metrics")
async def kb_metrics(_: User = Depends(require_manager)) -> dict:
    """Usage analytics — page counts, audit activity, top actors."""
    return await metrics.collect()
