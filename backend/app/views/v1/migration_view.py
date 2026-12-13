"""Migration view — admin-only control of the Papyrs background jobs."""
from fastapi import APIRouter, Depends

from app.controllers import migration_controller
from app.core.logging import get_logger
from app.dependencies.auth import require_manager
from app.models.enums import MigrationKind
from app.models.user import User
from app.schemas.migration import CookieUpdate, MigrationStatusOut, ReformatOneIn

logger = get_logger(__name__)
router = APIRouter(tags=["migrations"])


@router.get("/{kind}", response_model=MigrationStatusOut)
async def status(kind: MigrationKind, admin: User = Depends(require_manager)) -> MigrationStatusOut:
    job = await migration_controller.ensure_job(kind)
    return MigrationStatusOut.model_validate(job)


@router.post("/{kind}/start", response_model=MigrationStatusOut)
async def start(
    kind: MigrationKind, limit: int | None = None, admin: User = Depends(require_manager)
) -> MigrationStatusOut:
    """Start/resume a migration. `limit` (reformat only) caps how many pages this
    run processes; omit it to run to the end."""
    logger.info("Migration %s start/resume by admin=%s (limit=%s)", kind, admin.id, limit)
    job = await migration_controller.start(kind, admin.id, limit)
    return MigrationStatusOut.model_validate(job)


@router.post("/{kind}/reformat-one")
async def reformat_one(
    kind: MigrationKind, payload: ReformatOneIn, admin: User = Depends(require_manager)
) -> dict:
    """Reformat a single migrated page on demand — paste a Papyrs link (or a KB
    doc link/number). Runs synchronously and returns the outcome for that one
    doc, so an admin can confirm a fix without re-running the whole batch."""
    logger.info("Single reformat requested by admin=%s ref=%r", admin.id, payload.ref)
    return await migration_controller.reformat_one(payload.ref, admin.id)


@router.post("/{kind}/pause", response_model=MigrationStatusOut)
async def pause(kind: MigrationKind, admin: User = Depends(require_manager)) -> MigrationStatusOut:
    job = await migration_controller.pause(kind)
    return MigrationStatusOut.model_validate(job)


@router.post("/{kind}/reset", response_model=MigrationStatusOut)
async def reset(kind: MigrationKind, admin: User = Depends(require_manager)) -> MigrationStatusOut:
    """Zero the job back to IDLE so it can be re-run from scratch."""
    logger.info("Migration %s reset by admin=%s", kind, admin.id)
    job = await migration_controller.reset(kind)
    return MigrationStatusOut.model_validate(job)


@router.post("/{kind}/session-cookie", response_model=MigrationStatusOut)
async def session_cookie(
    kind: MigrationKind, payload: CookieUpdate, admin: User = Depends(require_manager)
) -> MigrationStatusOut:
    """Refresh the Papyrs session cookie mid-run (resumes if it was waiting)."""
    logger.info("Papyrs session cookie refreshed by admin=%s", admin.id)
    job = await migration_controller.set_cookie(kind, payload.cookie)
    return MigrationStatusOut.model_validate(job)
