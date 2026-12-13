"""Module controller — knowledge-base sections: seeding, access, and CRUD.

Modules are the user-managed replacement for the old fixed `PageCategory` enum.
The six originals are seeded as protected built-ins; admins manage the rest.
"""
import re
import time
from datetime import datetime, timezone

from fastapi import HTTPException, status

from app.core.config import settings
from app.core.logging import get_logger
from app.models.department_section import DepartmentSection
from app.models.enums import MANAGER_ROLES, Department
from app.models.module import Module
from app.models.page import Page
from app.models.user import User
from app.schemas.module import CardMerge, ModuleCreate, ModuleUpdate
from app.services.audit_service import record_audit

logger = get_logger(__name__)

# ── Module list cache ────────────────────────────────────────────────────────
# The module table is tiny and changes rarely (admins add/edit sections), but it
# is read on the hot path of nearly every request — access checks (accessible_
# slugs, get_module) hit it per page/list. Cache the full list in-process for a
# few seconds to drop that DB round-trip from those requests. Invalidated
# immediately on any module create/update/delete, so admin edits show at once;
# the TTL only bounds staleness if another process/worker made the change.
_MODULES_TTL = 30.0  # seconds
_modules_cache: list[Module] | None = None
_modules_cache_at: float = 0.0


def _invalidate_modules_cache() -> None:
    global _modules_cache
    _modules_cache = None


async def _all_modules() -> list[Module]:
    """The full module list, served from a short-lived in-process cache. Callers
    must treat the returned instances as READ-ONLY (they're shared)."""
    global _modules_cache, _modules_cache_at
    now = time.monotonic()
    if _modules_cache is None or now - _modules_cache_at >= _MODULES_TTL:
        _modules_cache = await Module.all()
        _modules_cache_at = now
    return _modules_cache

# Built-in modules — mirror the original six PageCategory buckets. Seeded once;
# admins may then edit label/icon/order/access, but these can never be deleted
# and keep their structural `grouping`/`slug`.
BUILTIN_MODULES = [
    {"slug": "properties", "label": "Property Handbooks", "icon": "building", "order": 10,
     "grouping": "suburb", "default_type": "building", "hidden": False,
     "staff_access": True, "allowed_teams": []},
    {"slug": "departments", "label": "Departments", "icon": "sitemap", "order": 20,
     "grouping": "department", "default_type": "general", "hidden": False,
     "staff_access": True, "allowed_teams": []},
    {"slug": "company", "label": "Company / General", "icon": "doc", "order": 30,
     "grouping": None, "default_type": "general", "hidden": False,
     "staff_access": True, "allowed_teams": []},
    {"slug": "employees", "label": "Employees & HR", "icon": "id-card", "order": 40,
     "grouping": None, "default_type": "general", "hidden": False,
     "staff_access": False, "allowed_teams": []},
    {"slug": "policies", "label": "Policies", "icon": "shield", "order": 50,
     "grouping": None, "default_type": "general", "hidden": False,
     "staff_access": False, "allowed_teams": []},
    # Card is shown in the grid, but its pages stay out of the default global
    # search/list (hidden=True) so retired content doesn't clutter results.
    {"slug": "archive", "label": "Archive", "icon": "archive", "order": 60,
     "grouping": None, "default_type": "general", "hidden": True,
     "staff_access": True, "allowed_teams": []},
]


async def ensure_builtin_modules() -> None:
    """Create any missing built-in modules. Idempotent; never overwrites edits."""
    existing = set(await Module.filter(is_builtin=True).values_list("slug", flat=True))
    created = False
    for spec in BUILTIN_MODULES:
        if spec["slug"] in existing:
            continue
        removed = spec["slug"] in settings.builtin_modules_removed_set
        await Module.create(is_builtin=True, removed=removed, **spec)
        created = True
        logger.info("Seeded built-in module '%s'", spec["slug"])
    if created:
        _invalidate_modules_cache()


# ── Access (Role + Team) ────────────────────────────────────────────────────
def is_manager(user: User) -> bool:
    return user.role in MANAGER_ROLES


def module_visible_to(user: User, module: Module) -> bool:
    """Whether the user may open this module (managers always can)."""
    if is_manager(user):
        return True
    if not module.staff_access:
        return False
    if module.allowed_teams:
        return bool(set(module.allowed_teams) & set(user.teams or []))
    return True


async def accessible_slugs(user: User) -> set[str] | None:
    """Slugs the user may open, or None to mean "all" (managers)."""
    if is_manager(user):
        return None
    mods = await _all_modules()
    return {m.slug for m in mods if module_visible_to(user, m)}


async def modules_map() -> dict[str, Module]:
    return {m.slug: m for m in await _all_modules()}


async def get_module(slug: str) -> Module | None:
    for m in await _all_modules():
        if m.slug == slug:
            return m
    return None


# ── Listing ─────────────────────────────────────────────────────────────────
async def list_modules(user: User) -> list[Module]:
    """Modules the user may open, ordered, each with a `page_count` badge.
    Managers see all; staff see only the subset their role/teams allow. The
    count reflects only the pages THIS user can actually see (per-document
    access + assignments), so staff never see an inflated badge."""
    from app.controllers import page_controller  # lazy import avoids a cycle

    mods = sorted(
        await Module.all(),
        key=lambda m: (m.slug == "archive", m.label.lower()),
    )

    scoped = await page_controller._restrict_for(
        Page.filter(archived_at__isnull=True), user
    )
    # Single GROUP BY aggregate instead of fetching every page row into Python.
    from tortoise.functions import Count
    rows = await scoped.group_by("category").annotate(cnt=Count("id")).values("category", "cnt")
    counts = {r["category"]: r["cnt"] for r in rows if r["category"]}

    # Show a module if the user may open it normally OR has at least one visible
    # document there — e.g. a doc in a locked module that was assigned to them —
    # so assigned docs are always reachable by browsing, not only via search.
    # Removed modules (via Remove or Merge) disappear from the grid for EVERYONE,
    # admins included — there is no restore-from-grid flow by design.
    visible = [
        m for m in mods
        if not m.removed and (module_visible_to(user, m) or counts.get(m.slug, 0) > 0)
    ]
    for m in visible:
        m.page_count = counts.get(m.slug, 0)
    return visible


# ── Mutations (Admin only; enforced in the view) ────────────────────────────
def _slugify(label: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", label.lower()).strip("-")
    return base or "module"


async def _unique_slug(label: str) -> str:
    base = _slugify(label)
    slug = base
    n = 2
    while await Module.exists(slug=slug):
        slug = f"{base}-{n}"
        n += 1
    return slug


async def create_module(admin: User, payload: ModuleCreate) -> Module:
    slug = await _unique_slug(payload.label)
    order = payload.order
    if order is None:
        last = await Module.all().order_by("-order").first()
        order = (last.order + 10) if last else 10
    module = await Module.create(
        slug=slug,
        label=payload.label.strip(),
        icon=payload.icon or "folder",
        order=order,
        is_builtin=False,
        grouping=None,  # custom modules are always flat
        default_type=payload.default_type or "general",
        hidden=payload.hidden,
        staff_access=payload.staff_access,
        allowed_teams=[t.value for t in payload.allowed_teams],
        created_by_id=admin.id,
    )
    _invalidate_modules_cache()
    await record_audit(
        actor_id=admin.id, action="create", entity_type="module", entity_id=module.id,
        after={"slug": module.slug, "label": module.label, "icon": module.icon,
               "staff_access": module.staff_access, "allowed_teams": module.allowed_teams,
               "hidden": module.hidden},
    )
    logger.info("Module created slug=%s by admin=%s", module.slug, admin.id)
    return module


async def get_module_detail(user: User, module_id: int) -> Module:
    """A single module including its page-builder `layout`. Gated by module
    access so a locked module's page can't leak to staff who can't open it."""
    module = await Module.get_or_none(id=module_id)
    if module is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Module not found")
    if not module_visible_to(user, module):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You can't open this module")
    return module


def _module_snapshot(m: Module) -> dict:
    return {
        "label": m.label, "icon": m.icon, "order": m.order, "hidden": m.hidden,
        "removed": m.removed,
        "staff_access": m.staff_access, "allowed_teams": list(m.allowed_teams or []),
        "default_type": m.default_type,
        # Record only that the layout changed (row count), not the whole blob.
        "layout_rows": len((m.layout or {}).get("rows", [])) if isinstance(m.layout, dict) else 0,
    }


async def update_module(admin: User, module_id: int, payload: ModuleUpdate) -> Module:
    module = await Module.get_or_none(id=module_id)
    if module is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Module not found")

    before = _module_snapshot(module)
    data = payload.model_dump(exclude_unset=True)
    if "label" in data and data["label"]:
        module.label = data["label"].strip()
    if "icon" in data and data["icon"]:
        module.icon = data["icon"]
    if "order" in data and data["order"] is not None:
        module.order = data["order"]
    if "hidden" in data and data["hidden"] is not None:
        module.hidden = data["hidden"]
    if "removed" in data and data["removed"] is not None:
        module.removed = data["removed"]
    if "staff_access" in data and data["staff_access"] is not None:
        module.staff_access = data["staff_access"]
    if "allowed_teams" in data and data["allowed_teams"] is not None:
        module.allowed_teams = [
            t.value if isinstance(t, Department) else t for t in data["allowed_teams"]
        ]
    if "default_type" in data and data["default_type"]:
        module.default_type = data["default_type"]
    if "layout" in data:
        from app.services.layout import sanitize_layout
        module.layout = sanitize_layout(data["layout"])

    await module.save()
    _invalidate_modules_cache()
    await record_audit(
        actor_id=admin.id, action="update", entity_type="module", entity_id=module.id,
        before=before, after=_module_snapshot(module),
    )
    logger.info("Module updated slug=%s by admin=%s", module.slug, admin.id)
    return module


async def delete_module(admin: User, module_id: int) -> None:
    """Soft delete — remove the module's card from the KB grid. Its documents are
    kept (they still resolve their category label and stay reachable by search /
    direct link) and a manager can restore the card by un-removing it. Built-ins
    are re-seeded on startup, so a hard delete would just reappear; soft removal
    is the only removal that sticks for them, and we use it for custom modules
    too so removal is always reversible and never orphans pages."""
    module = await Module.get_or_none(id=module_id)
    if module is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Module not found")
    before = _module_snapshot(module)
    module.removed = True
    await module.save()
    _invalidate_modules_cache()
    await record_audit(
        actor_id=admin.id, action="delete", entity_type="module",
        entity_id=module.id, before=before, after=_module_snapshot(module),
    )
    logger.info("Module soft-removed slug=%s by admin=%s", module.slug, admin.id)


# ── Card merge ────────────────────────────────────────────────────────────────
async def _dept_module_slug() -> str:
    """Slug of the department-grouped module (the "Departments" section) — the
    category every department tile's pages live under."""
    for m in await _all_modules():
        if m.grouping == "department":
            return m.slug
    return "departments"


def _valid_department(value: str) -> None:
    if value not in Department._value2member_map_:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Unknown department")


async def merge_cards(admin: User, payload: CardMerge) -> dict:
    """Move every document from the source card into the target card, then
    soft-remove the source card. Works across kinds:

      - module source  → pages with category = source slug
      - dept   source  → pages in the Departments module with department = value
      - module target  → moved pages get category = target slug
      - dept   target  → moved pages get category = Departments slug + department

    The source card is soft-removed (module.removed / DepartmentSection.hidden)
    and the target card is made visible (un-removed / un-hidden) so the combined
    card is always shown. Documents are preserved — nothing is deleted.
    """
    src, tgt = payload.source, payload.target
    if src.kind == tgt.kind and src.ref == tgt.ref:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Can't merge a card into itself.")

    dept_slug = await _dept_module_slug()

    # Resolve the source and the set of pages it owns.
    if src.kind == "module":
        smod = await Module.get_or_none(slug=src.ref)
        if smod is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Source module not found")
        if smod.grouping == "department":
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                "Merge individual department tiles, not the whole Departments section.",
            )
        src_qs = Page.filter(category=src.ref)
        src_label = smod.label
    else:
        _valid_department(src.ref)
        src_qs = Page.filter(category=dept_slug, department=src.ref)
        src_label = src.ref

    # Resolve the target and the field changes each moved page needs.
    if tgt.kind == "module":
        tmod = await Module.get_or_none(slug=tgt.ref)
        if tmod is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Target module not found")
        if tmod.grouping == "department":
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                "Pick a specific department tile as the target, not the whole Departments section.",
            )
        update: dict = {"category": tgt.ref}
    else:
        _valid_department(tgt.ref)
        update = {"category": dept_slug, "department": Department(tgt.ref)}

    moved = await src_qs.count()
    if moved:
        update["updated_by_id"] = admin.id
        update["updated_at"] = datetime.now(timezone.utc)
        await src_qs.update(**update)

    # Soft-remove the (now empty) source card.
    if src.kind == "module":
        smod.removed = True
        await smod.save()
    else:
        row = await DepartmentSection.get_or_none(department=src.ref)
        if row is None:
            row = await DepartmentSection.create(department=src.ref)
        row.hidden = True
        if not row.created_by_id:
            row.created_by_id = admin.id
        await row.save()

    # Make sure the target card is visible (you just merged into it).
    if tgt.kind == "module":
        if tmod.removed:
            tmod.removed = False
            await tmod.save()
    else:
        trow = await DepartmentSection.get_or_none(department=tgt.ref)
        if trow and trow.hidden:
            trow.hidden = False
            await trow.save()

    _invalidate_modules_cache()
    await record_audit(
        actor_id=admin.id, action="merge", entity_type="module", entity_id=None,
        before={"source_kind": src.kind, "source": src.ref, "label": src_label},
        after={"target_kind": tgt.kind, "target": tgt.ref, "moved": moved},
    )
    logger.info(
        "Cards merged %s:%s -> %s:%s (%d pages) by admin=%s",
        src.kind, src.ref, tgt.kind, tgt.ref, moved, admin.id,
    )
    return {"moved": moved, "target_kind": tgt.kind, "target_ref": tgt.ref}
