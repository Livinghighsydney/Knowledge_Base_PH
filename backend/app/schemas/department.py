"""Department section request/response schemas.

A "department section" is the editable presentation of a fixed `Department`
enum value (see app/models/department_section.py). The GET response carries the
merged view (override applied over code defaults); `label`/`icon` may be null,
in which case the frontend falls back to its built-in taxonomy.
"""
from pydantic import BaseModel, Field

from app.models.enums import Department


class DepartmentOut(BaseModel):
    # The enum value (stable identity used everywhere else in the system).
    value: str
    # Display overrides — null means "use the code default".
    label: str | None = None
    icon: str | None = None
    order: int = 100
    hidden: bool = False
    staff_access: bool = True
    allowed_teams: list[Department] = []


class DepartmentDetailOut(DepartmentOut):
    """Single-department response — adds the page-builder `layout` JSON."""
    layout: dict | None = None


class DepartmentUpdate(BaseModel):
    """All fields optional; only provided ones change. Editing a department the
    first time lazily creates its override row."""
    label: str | None = Field(default=None, max_length=120)
    icon: str | None = Field(default=None, max_length=40)
    order: int | None = None
    hidden: bool | None = None
    staff_access: bool | None = None
    allowed_teams: list[Department] | None = None
    # Page-builder layout JSON (see app/services/layout.py). Pass null/{} to clear.
    layout: dict | None = None
