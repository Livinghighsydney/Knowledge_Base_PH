"""Page request/response schemas."""
from datetime import datetime

from pydantic import BaseModel, ConfigDict, model_validator

from app.models.enums import (
    AUTHORABLE_PAGE_TYPES,
    AssignmentLevel,
    Department,
    PageSource,
    PageStatus,
    PageType,
    PageVisibility,
)


class AssigneeIn(BaseModel):
    """A per-document assignment sent by a manager: grant `user_id` access to
    this page at `level` (view/edit)."""
    user_id: int
    level: AssignmentLevel = AssignmentLevel.VIEW


class AssigneeOut(BaseModel):
    """An assignment enriched with the assigned user's display info (for the
    editor's people-picker)."""
    user_id: int
    level: AssignmentLevel
    display_name: str
    email: str
    avatar_url: str | None = None


class ChildPageItem(BaseModel):
    """Lightweight sub-page summary included in PageOut.children."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    updated_at: datetime


class PageCreate(BaseModel):
    type: PageType
    title: str
    content: str | None = None
    # top-level browse bucket (a Module slug); if omitted the controller derives
    # it from the page type
    category: str | None = None
    visibility: PageVisibility | None = None
    # building fields
    address: str | None = None
    suburb: str | None = None
    bedrooms: int | None = None
    bathrooms: int | None = None
    # owning department (required for department pages, optional elsewhere)
    department: Department | None = None
    # per-document assignments (managers only; ignored/rejected otherwise)
    assignees: list[AssigneeIn] | None = None
    # parent page (one level deep only — enforced in the controller)
    parent_id: int | None = None

    @model_validator(mode="after")
    def validate_type(self):
        if self.type not in AUTHORABLE_PAGE_TYPES:
            raise ValueError("WordPress pages cannot be created manually")
        if self.type == PageType.BUILDING and not self.address:
            raise ValueError("Building pages require an address")
        if self.type == PageType.DEPARTMENT and not self.department:
            raise ValueError("Department pages require a department")
        return self


class PageUpdate(BaseModel):
    title: str | None = None
    content: str | None = None
    # reclassification fields (type/category changes are manager-gated in the view)
    type: PageType | None = None
    category: str | None = None
    visibility: PageVisibility | None = None
    status: PageStatus | None = None
    address: str | None = None
    suburb: str | None = None
    bedrooms: int | None = None
    bathrooms: int | None = None
    department: Department | None = None
    # per-document assignments (managers only). None = leave unchanged.
    assignees: list[AssigneeIn] | None = None
    # re-parenting is manager-only (enforced in the view)
    parent_id: int | None = None


class PageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    type: PageType
    category: str | None
    visibility: PageVisibility
    status: PageStatus
    title: str
    content: str | None
    address: str | None
    suburb: str | None
    bedrooms: int | None
    bathrooms: int | None
    department: Department | None
    source: PageSource
    updated_by_id: int | None
    created_at: datetime
    updated_at: datetime
    archived_at: datetime | None = None
    # assignment info (populated by the controller, not the ORM row)
    assignees: list[AssigneeOut] = []
    can_edit: bool = True
    # nesting (populated by serialize_page)
    parent_id: int | None = None
    parent_title: str | None = None
    children: list[ChildPageItem] = []


class PageListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    type: PageType
    category: str | None
    visibility: PageVisibility
    title: str
    suburb: str | None
    department: Department | None
    updated_by_id: int | None
    updated_at: datetime
    sort_order: int | None = None
    parent_id: int | None = None


class PageReorderItem(BaseModel):
    id: int
    sort_order: int


# ── Browse tree ───────────────────────────────────────────────────────────
class TreeNode(BaseModel):
    """A sub-category node: a suburb (properties) or department (departments),
    or the category itself for flat categories."""
    key: str            # machine value (suburb text / department enum / "")
    label: str          # display label
    count: int


class CategoryNode(BaseModel):
    category: str            # module slug
    label: str
    icon: str = "folder"
    count: int
    restricted: bool         # managers-only module (staff can't open it)
    hidden: bool = False     # kept out of default global search
    grouping: str | None = None
    default_type: str = "general"
    staff_access: bool = True
    allowed_teams: list[str] = []
    is_builtin: bool = True
    children: list[TreeNode]  # empty for flat categories


# ── Analytics (Overview) ──────────────────────────────────────────────────
class StatBucket(BaseModel):
    key: str
    label: str
    count: int


class RecentDoc(BaseModel):
    id: int
    title: str
    category: str | None
    updated_at: datetime


class PageStats(BaseModel):
    """Role-scoped knowledge-base analytics for the Overview dashboard."""
    total: int
    by_category: list[StatBucket]
    by_department: list[StatBucket]
    draft: int
    published: int
    updated_7d: int
    updated_30d: int
    stale_90d: int
    recent: list[RecentDoc]
