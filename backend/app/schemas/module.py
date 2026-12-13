"""Module request/response schemas (knowledge-base sections)."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import Department


class ModuleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    slug: str
    label: str
    icon: str
    order: int
    is_builtin: bool
    grouping: str | None = None
    default_type: str
    hidden: bool
    removed: bool = False
    staff_access: bool
    allowed_teams: list[Department] = []
    # Populated for the management list so admins see how many pages a module
    # holds before deleting it. Omitted (None) on lightweight responses.
    page_count: int | None = None
    created_at: datetime


class ModuleDetailOut(ModuleOut):
    """Single-module response — adds the page-builder `layout` JSON that the
    lightweight list response omits."""
    layout: dict | None = None


class ModuleCreate(BaseModel):
    label: str = Field(min_length=1, max_length=120)
    icon: str = Field(default="folder", max_length=40)
    hidden: bool = False
    # Access (Role + Team). Managers always have access regardless.
    staff_access: bool = True
    allowed_teams: list[Department] = []
    default_type: str = "general"
    order: int | None = None


class ModuleUpdate(BaseModel):
    """All fields optional; only provided ones change. Built-ins accept the same
    fields except slug/grouping, which are structural and fixed in code."""
    label: str | None = Field(default=None, min_length=1, max_length=120)
    icon: str | None = Field(default=None, max_length=40)
    hidden: bool | None = None
    removed: bool | None = None  # set False to restore a soft-removed module
    staff_access: bool | None = None
    allowed_teams: list[Department] | None = None
    default_type: str | None = None
    order: int | None = None
    # Page-builder layout JSON (see app/services/layout.py). Pass null/{} to clear.
    layout: dict | None = None


# ── Card merge ────────────────────────────────────────────────────────────────
# A "card" on the KB grid is either a module (ref = slug) or a department tile
# (ref = Department value). Merging moves every document from the source card
# into the target card, then soft-removes the (now empty) source card.
class CardRef(BaseModel):
    kind: Literal["module", "department"]
    ref: str


class CardMerge(BaseModel):
    source: CardRef
    target: CardRef


class CardMergeResult(BaseModel):
    moved: int
    target_kind: str
    target_ref: str
