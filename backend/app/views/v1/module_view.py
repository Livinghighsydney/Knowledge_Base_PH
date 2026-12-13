"""Module view — knowledge-base sections. Reading is open to any authenticated
user (scoped to what they may access); creating/editing/deleting is Admin-only."""
from fastapi import APIRouter, Depends, status

from app.controllers import module_controller
from app.core.logging import get_logger
from app.dependencies.auth import get_current_user, require_admin
from app.models.user import User
from app.schemas.module import (
    CardMerge, CardMergeResult, ModuleCreate, ModuleDetailOut, ModuleOut,
    ModuleUpdate,
)

logger = get_logger(__name__)
router = APIRouter(tags=["modules"])


@router.get("", response_model=list[ModuleOut])
async def list_modules(user: User = Depends(get_current_user)) -> list:
    """Modules the caller may open, each with a page count."""
    return await module_controller.list_modules(user)


@router.post("", response_model=ModuleOut, status_code=status.HTTP_201_CREATED)
async def create_module(payload: ModuleCreate, admin: User = Depends(require_admin)):
    """Admin creates a custom module."""
    logger.debug("POST /modules by admin=%s", admin.id)
    return await module_controller.create_module(admin, payload)


@router.post("/merge", response_model=CardMergeResult)
async def merge_cards(payload: CardMerge, admin: User = Depends(require_admin)):
    """Admin merges one KB card (module or department tile) into another: all of
    the source's documents move to the target, then the source card is removed."""
    logger.debug(
        "POST /modules/merge %s:%s -> %s:%s by admin=%s",
        payload.source.kind, payload.source.ref, payload.target.kind, payload.target.ref, admin.id,
    )
    return await module_controller.merge_cards(admin, payload)


@router.get("/{module_id}", response_model=ModuleDetailOut)
async def get_module(module_id: int, user: User = Depends(get_current_user)):
    """A single module including its page-builder layout."""
    return await module_controller.get_module_detail(user, module_id)


@router.patch("/{module_id}", response_model=ModuleOut)
async def update_module(
    module_id: int, payload: ModuleUpdate, admin: User = Depends(require_admin)
):
    """Admin edits a module (label, icon, order, access, visibility)."""
    logger.debug("PATCH /modules/%s by admin=%s", module_id, admin.id)
    return await module_controller.update_module(admin, module_id, payload)


@router.delete("/{module_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_module(module_id: int, admin: User = Depends(require_admin)) -> None:
    """Admin deletes a custom, empty module. Built-ins are protected."""
    logger.debug("DELETE /modules/%s by admin=%s", module_id, admin.id)
    await module_controller.delete_module(admin, module_id)
