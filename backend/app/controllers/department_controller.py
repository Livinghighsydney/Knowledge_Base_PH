"""Department section controller — editable overrides for the department tiles.

Departments themselves are a fixed enum (see app/models/enums.Department); this
layer only governs how each one is *presented* in the knowledge-base grid
(label, icon, ordering), who may open the tile (staff_access / allowed_teams)
and whether it shows at all (hidden). Reading the merged config is open to any
authenticated user (the taxonomy is not secret and documents stay access-scoped
by page_controller); editing/soft-deleting is Admin-only (enforced in the view).
"""
from fastapi import HTTPException, status

from app.core.logging import get_logger
from app.models.department_section import DepartmentSection
from app.models.enums import Department
from app.models.user import User
from app.schemas.department import DepartmentUpdate
from app.services.audit_service import record_audit

logger = get_logger(__name__)

# Canonical tile order = enum declaration order (×10 so overrides can slot in).
_DEFAULT_ORDER = {d.value: (i + 1) * 10 for i, d in enumerate(Department)}


def _merged(value: str, row: DepartmentSection | None) -> dict:
    """Merge an override row (if any) over the code defaults for one department."""
    return {
        "value": value,
        "label": row.label if row else None,
        "icon": row.icon if row else None,
        "order": (row.order if row and row.order is not None else _DEFAULT_ORDER.get(value, 100)),
        "hidden": bool(row.hidden) if row else False,
        "staff_access": bool(row.staff_access) if row else True,
        "allowed_teams": list(row.allowed_teams or []) if row else [],
    }


async def list_departments() -> list[dict]:
    """The merged config for every department, ordered for display."""
    rows = {r.department: r for r in await DepartmentSection.all()}
    merged = [_merged(d.value, rows.get(d.value)) for d in Department]
    merged.sort(key=lambda m: (m["order"], m["value"]))
    return merged


async def overrides_map() -> dict[str, DepartmentSection]:
    """value -> override row, for callers that need the raw records."""
    return {r.department: r for r in await DepartmentSection.all()}


async def get_department_detail(value: str) -> dict:
    """Merged config for one department plus its page-builder layout."""
    _validate(value)
    row = await DepartmentSection.get_or_none(department=value)
    merged = _merged(value, row)
    merged["layout"] = row.layout if row else None
    return merged


def _snapshot(row: DepartmentSection) -> dict:
    return {
        "label": row.label, "icon": row.icon, "order": row.order,
        "hidden": row.hidden, "staff_access": row.staff_access,
        "allowed_teams": list(row.allowed_teams or []),
    }


async def _get_or_create(value: str) -> DepartmentSection:
    row = await DepartmentSection.get_or_none(department=value)
    if row is None:
        row = await DepartmentSection.create(department=value, order=_DEFAULT_ORDER.get(value, 100))
    return row


def _validate(value: str) -> None:
    if value not in Department._value2member_map_:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Unknown department")


async def update_department(admin: User, value: str, payload: DepartmentUpdate) -> dict:
    _validate(value)
    existed = await DepartmentSection.exists(department=value)
    row = await _get_or_create(value)
    before = _snapshot(row) if existed else None

    data = payload.model_dump(exclude_unset=True)
    if "label" in data:
        label = (data["label"] or "").strip()
        row.label = label or None
    if "icon" in data:
        row.icon = data["icon"] or None
    if "order" in data and data["order"] is not None:
        row.order = data["order"]
    if "hidden" in data and data["hidden"] is not None:
        row.hidden = data["hidden"]
    if "staff_access" in data and data["staff_access"] is not None:
        row.staff_access = data["staff_access"]
    if "allowed_teams" in data and data["allowed_teams"] is not None:
        row.allowed_teams = [
            t.value if isinstance(t, Department) else t for t in data["allowed_teams"]
        ]
    if "layout" in data:
        from app.services.layout import sanitize_layout
        row.layout = sanitize_layout(data["layout"])
    if not row.created_by_id:
        row.created_by_id = admin.id
    await row.save()

    await record_audit(
        actor_id=admin.id, action="update", entity_type="department_section",
        entity_id=row.id, before=before, after=_snapshot(row),
    )
    logger.info("Department section updated value=%s by admin=%s", value, admin.id)
    return _merged(value, row)


async def delete_department(admin: User, value: str) -> None:
    """Soft delete — hide the tile. The enum value stays referenceable by teams
    and existing documents; a manager can restore it by un-hiding."""
    _validate(value)
    row = await _get_or_create(value)
    before = _snapshot(row)
    row.hidden = True
    if not row.created_by_id:
        row.created_by_id = admin.id
    await row.save()
    await record_audit(
        actor_id=admin.id, action="delete", entity_type="department_section",
        entity_id=row.id, before=before, after=_snapshot(row),
    )
    logger.info("Department section hidden value=%s by admin=%s", value, admin.id)
