"""Page view — knowledge-store CRUD endpoints.

RBAC (per CLAUDE.md):
- Staff & Admin: create/edit building and department pages.
- Admin only: create/edit general pages, and delete any page.
- WordPress-sourced pages are read-only in-app.
- Reclassification (changing type/category/visibility) is manager-only.
- Restricted pages (Employees/Policies) are manager-only to read.
"""
from fastapi import APIRouter, Depends, HTTPException, status

from app.controllers import page_controller
from app.core.logging import get_logger
from app.dependencies.auth import get_current_user, require_manager
from app.models.enums import (
    MANAGER_ROLES,
    Department,
    PageType,
)
from app.models.page import Page
from app.models.user import User
from app.schemas.page import (
    CategoryNode,
    ChildPageItem,
    PageCreate,
    PageListItem,
    PageOut,
    PageReorderItem,
    PageStats,
    PageUpdate,
)

logger = get_logger(__name__)
router = APIRouter(tags=["pages"])

# Fields on a page-update that count as reclassification (manager-only).
_RECLASSIFY_FIELDS = ("type", "category", "visibility", "status")


def _guard_authoring(user: User, page_type: PageType) -> None:
    """Enforce who may create/edit a given page type."""
    if page_type == PageType.WORDPRESS:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "WordPress pages are read-only")


@router.post("", response_model=PageOut, status_code=status.HTTP_201_CREATED)
async def create_page(payload: PageCreate, user: User = Depends(get_current_user)) -> PageOut:
    _guard_authoring(user, payload.type)
    if payload.assignees is not None and user.role not in MANAGER_ROLES:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only managers can assign documents")
    page = await page_controller.create_page(user, payload)
    return await page_controller.serialize_page(page, user)


@router.get("", response_model=list[PageListItem])
async def list_pages(
    type: PageType | None = None,
    category: str | None = None,
    department: Department | None = None,
    q: str | None = None,
    archived: bool = False,
    root_only: bool = False,
    user: User = Depends(get_current_user),
) -> list[Page]:
    return await page_controller.list_pages(
        user, type, category, department, q, archived, root_only=root_only
    )


@router.get("/tree", response_model=list[CategoryNode])
async def page_tree(user: User = Depends(get_current_user)) -> list[CategoryNode]:
    """Category -> sub-category browse tree with counts, scoped to the role."""
    return await page_controller.build_tree(user)


@router.get("/stats", response_model=PageStats)
async def page_stats(user: User = Depends(get_current_user)) -> PageStats:
    """Knowledge-base analytics for the Overview, scoped to the caller's role."""
    return await page_controller.page_stats(user)


@router.patch("/reorder", status_code=status.HTTP_204_NO_CONTENT)
async def reorder_pages(
    payload: list[PageReorderItem],
    user: User = Depends(require_manager),
) -> None:
    """Persist custom sort_order for a set of pages (drag-and-drop reorder).
    Must be declared before /{page_id} so 'reorder' is not parsed as an int."""
    await page_controller.reorder_pages(user, payload)


@router.get("/{page_id}/children", response_model=list[ChildPageItem])
async def list_children(page_id: int, user: User = Depends(get_current_user)) -> list:
    """Return the direct sub-pages of a page (one level deep, visibility-scoped)."""
    page = await page_controller.get_page_or_404(page_id, user)
    return await page_controller.list_children(page.id, user)


@router.post("/{page_id}/orphan-children", status_code=status.HTTP_204_NO_CONTENT)
async def orphan_children(page_id: int, manager: User = Depends(require_manager)) -> None:
    """Promote all direct sub-pages to root pages (parent_id → NULL).
    Used when a parent is deleted/archived but the user wants to keep its children."""
    page = await page_controller.get_page_or_404(page_id, manager)
    await page_controller.orphan_children(page.id, manager)


@router.get("/{page_id}", response_model=PageOut)
async def get_page(page_id: int, user: User = Depends(get_current_user)) -> PageOut:
    page = await page_controller.get_page_or_404(page_id, user)
    return await page_controller.serialize_page(page, user)


@router.patch("/{page_id}", response_model=PageOut)
async def update_page(
    page_id: int, payload: PageUpdate, user: User = Depends(get_current_user)
) -> PageOut:
    page = await page_controller.get_page_or_404(page_id, user)
    _guard_authoring(user, page.type)
    # A view-only assignee (or anyone without normal access) cannot edit.
    if not await page_controller.may_edit(user, page):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, "You don't have permission to edit this page"
        )
    # Only managers may reclassify a page (move category, change visibility, etc.).
    sent = payload.model_dump(exclude_unset=True)
    if any(f in sent for f in _RECLASSIFY_FIELDS) and user.role not in MANAGER_ROLES:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Only managers can change a page's category or visibility",
        )
    # Only managers may set per-document assignments.
    if "assignees" in payload.model_fields_set and user.role not in MANAGER_ROLES:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only managers can assign documents")
    # Re-parenting (moving a page under a different parent) is manager-only.
    if "parent_id" in payload.model_fields_set and user.role not in MANAGER_ROLES:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only managers can re-parent pages")
    # If moving to a new type, re-check authoring rules for the target type.
    if payload.type is not None:
        _guard_authoring(user, payload.type)
    page = await page_controller.update_page(user, page, payload)
    return await page_controller.serialize_page(page, user)


@router.post("/{page_id}/archive", response_model=PageOut)
async def archive_page(page_id: int, manager: User = Depends(require_manager)) -> PageOut:
    """Archive a page (e.g. a property we no longer manage): keep it for future
    reference but hide it from browse, search, counts and the chatbot. Managers
    only. Restore with the endpoint below."""
    page = await page_controller.get_page_or_404(page_id, manager)
    page = await page_controller.set_archived(manager, page, True)
    return await page_controller.serialize_page(page, manager)


@router.post("/{page_id}/restore", response_model=PageOut)
async def restore_page(page_id: int, manager: User = Depends(require_manager)) -> PageOut:
    """Restore an archived page back to where it was. Managers only."""
    page = await page_controller.get_page_or_404(page_id, manager)
    page = await page_controller.set_archived(manager, page, False)
    return await page_controller.serialize_page(page, manager)


@router.delete("/{page_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_page(page_id: int, manager: User = Depends(require_manager)) -> None:
    page = await page_controller.get_page_or_404(page_id, manager)
    await page_controller.delete_page(manager, page)
