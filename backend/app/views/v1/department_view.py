"""Department section view — editable presentation of the fixed department
taxonomy. Reading the merged config is open to any authenticated user; editing
and soft-deleting (hiding) a section is Admin-only."""
from fastapi import APIRouter, Depends, status

from app.controllers import department_controller
from app.core.logging import get_logger
from app.dependencies.auth import get_current_user, require_admin
from app.models.user import User
from app.schemas.department import DepartmentDetailOut, DepartmentOut, DepartmentUpdate

logger = get_logger(__name__)
router = APIRouter(tags=["departments"])


@router.get("", response_model=list[DepartmentOut])
async def list_departments(user: User = Depends(get_current_user)) -> list:
    """The merged display/access config for every department tile."""
    return await department_controller.list_departments()


@router.get("/{value}", response_model=DepartmentDetailOut)
async def get_department(value: str, user: User = Depends(get_current_user)):
    """One department's merged config plus its page-builder layout."""
    return await department_controller.get_department_detail(value)


@router.patch("/{value}", response_model=DepartmentOut)
async def update_department(
    value: str, payload: DepartmentUpdate, admin: User = Depends(require_admin)
):
    """Admin edits a department tile (label, icon, order, access, hidden)."""
    logger.debug("PATCH /departments/%s by admin=%s", value, admin.id)
    return await department_controller.update_department(admin, value, payload)


@router.delete("/{value}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_department(value: str, admin: User = Depends(require_admin)) -> None:
    """Admin hides a department tile (soft delete — the enum value is kept)."""
    logger.debug("DELETE /departments/%s by admin=%s", value, admin.id)
    await department_controller.delete_department(admin, value)
