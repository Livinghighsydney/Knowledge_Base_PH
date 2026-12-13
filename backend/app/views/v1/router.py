"""API v1 router aggregator.

Each feature's view gets included here as it's built (auth, documents,
conversations, admin, sync). main.py mounts this under settings.api_v1_prefix.
"""
import importlib.util

from fastapi import APIRouter

from app.core.logging import get_logger
from app.monitoring import router as monitoring_router
from app.views.v1 import (
    analytics_view, audit_view, auth_view, comment_view, department_view,
    form_view, import_view, kb_layout_view, media_view,
    module_view, page_view, system_view, user_view,
)

logger = get_logger(__name__)

# The one-time Papyrs migration ships only where its package exists
# (app/services/papyrs/). Without it the /migrations routes are not mounted.
_HAS_PAPYRS = importlib.util.find_spec("app.services.papyrs") is not None

api_router = APIRouter()
api_router.include_router(system_view.router)
api_router.include_router(auth_view.router, prefix="/auth")
api_router.include_router(user_view.router, prefix="/users")
api_router.include_router(page_view.router, prefix="/pages")
api_router.include_router(module_view.router, prefix="/modules")
api_router.include_router(department_view.router, prefix="/departments")
api_router.include_router(media_view.router, prefix="/media")
api_router.include_router(import_view.router, prefix="/import")
if _HAS_PAPYRS:
    from app.views.v1 import migration_view

    api_router.include_router(migration_view.router, prefix="/migrations")
else:
    logger.info("Papyrs migration package not present; /migrations not mounted")
api_router.include_router(audit_view.router, prefix="/audit")
api_router.include_router(comment_view.router, prefix="/comments")
api_router.include_router(form_view.router, prefix="/forms")
api_router.include_router(kb_layout_view.router, prefix="/kb-layout")
api_router.include_router(analytics_view.router, prefix="/analytics")
api_router.include_router(monitoring_router.router, prefix="/monitor")
logger.debug("v1 router assembled: system, auth, users, pages, media, import, migrations, audit")
