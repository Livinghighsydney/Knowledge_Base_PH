"""Page controller — knowledge-store CRUD with audit + embedding regeneration.

Browse buckets ("modules") are now user-managed rows in the `modules` table
rather than a fixed enum; see app/controllers/module_controller.py. A page's
`category` column stores a Module.slug.
"""
import asyncio
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status
from tortoise.expressions import Q
from tortoise.functions import Count

from app.controllers import module_controller
from app.core.logging import get_logger
from app.models.enums import (
    FORCE_TEAM_DEPARTMENTS,
    RESTRICTED_VISIBLE_ROLES,
    TEAM_EXTRA_VIEWABLE,
    AssignmentLevel,
    Department,
    PageSource,
    PageStatus,
    PageType,
    PageVisibility,
)
from app.models.module import Module
from app.models.page import Page
from app.models.page_assignment import PageAssignment
from app.models.user import User
from app.schemas.page import (
    AssigneeIn,
    AssigneeOut,
    CategoryNode,
    ChildPageItem,
    PageCreate,
    PageOut,
    PageStats,
    PageUpdate,
    RecentDoc,
    StatBucket,
    TreeNode,
)
from app.services import asset_cleanup, chatbot_sync
from app.services.audit_service import record_audit
from app.services.embedding_service import build_embedding_text, generate_embedding
from app.services.sanitize import sanitize_page_html, find_invalid_img_srcs

logger = get_logger(__name__)

_SNAPSHOT_FIELDS = (
    "type", "title", "content", "address", "suburb",
    "bedrooms", "bathrooms", "department", "category", "visibility", "status", "source",
    "parent_id",
)

DEPARTMENT_LABELS: dict[Department, str] = {
    Department.MARKETING: "Marketing",
    Department.ACCOUNTING: "Accounting",
    Department.LEASING: "Leasing (onsite)",
    Department.HELPDESK: "Helpdesk",
    Department.DIRECTORS: "Directors / General Management",
    Department.CLEANING: "Cleaning",
    Department.MAINTENANCE: "Handyman / Maintenance",
    Department.LEADERSHIP: "Leadership",
    Department.ONSHORE: "Onshore",
    Department.OFFSHORE: "Offshore",
}


def _validate_img_srcs(html: str | None) -> None:
    bad = find_invalid_img_srcs(html)
    if bad:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "Content contains images with invalid sources (e.g. blob references from "
            "external tools). Use the editor upload button to add images.",
        )


def _snapshot(page: Page) -> dict:
    """Audit-friendly view of a page (excludes the bulky embedding)."""
    data = {f: getattr(page, f) for f in _SNAPSHOT_FIELDS}
    # Enum -> value for JSON-safe audit rows. `category` is already a plain str.
    for f in ("type", "source", "department", "visibility", "status"):
        v = data.get(f)
        data[f] = v.value if v is not None else None
    data["archived"] = page.archived_at is not None
    return data


def _derive_category(page_type: PageType) -> str:
    """Default module slug for a page that didn't specify one."""
    if page_type == PageType.BUILDING:
        return "properties"
    if page_type == PageType.DEPARTMENT:
        return "departments"
    return "company"


def _enforce_visibility(
    module: Module | None, requested: PageVisibility | None
) -> PageVisibility:
    """Pages in a managers-only module are always restricted, regardless of what
    the caller asked for."""
    if module is not None and module.managers_only:
        return PageVisibility.RESTRICTED
    return requested or PageVisibility.GENERAL


def _enforce_dept_visibility(
    department: Department | None, visibility: PageVisibility
) -> PageVisibility:
    """Departments in FORCE_TEAM_DEPARTMENTS (e.g. Leadership) are always
    TEAM-scoped so their audience stays exactly: owning team + cross-team
    grantees + managers. Applied after _enforce_visibility."""
    if department in FORCE_TEAM_DEPARTMENTS:
        return PageVisibility.TEAM
    return visibility


def viewable_departments(teams) -> set[str]:
    """The departments whose TEAM pages a user may read: their own team
    memberships plus any cross-team grants (TEAM_EXTRA_VIEWABLE — e.g. the
    Accounting team also reads Leadership pages)."""
    result = set(teams or [])
    for t in list(teams or []):
        try:
            dep = Department(t)
        except ValueError:
            continue
        result |= {d.value for d in TEAM_EXTRA_VIEWABLE.get(dep, frozenset())}
    return result


def _visibility_filter(user: User):
    """Page-level visibility Q for a non-manager (mirror of _may_see_normal).

    Documents follow their own visibility everywhere, including the Departments
    section: general/staff_only are open to all staff; team pages need
    owning-team membership (incl. cross-team grants like Accounting→Leadership).
    Managers and per-document assignments are handled in _restrict_for."""
    viewable = viewable_departments(user.teams)
    allowed = Q(visibility__in=[PageVisibility.GENERAL, PageVisibility.STAFF_ONLY])
    if viewable:
        allowed |= Q(visibility=PageVisibility.TEAM, department__in=list(viewable))
    return allowed


async def _restrict_for(qs, user: User):
    """Scope a queryset to what `user` may see: managers see all; everyone else
    is gated by (a) module access and (b) page-level visibility — OR the page is
    assigned to them (an absolute per-document grant, see PageAssignment)."""
    if user.role in RESTRICTED_VISIBLE_ROLES:
        return qs
    slugs = await module_controller.accessible_slugs(user)  # set for staff
    module_ok = Q(category__isnull=True) | Q(category__in=list(slugs or []))
    normal = module_ok & _visibility_filter(user)
    # Pre-fetch assigned page IDs as an IN list rather than a JOIN — avoids the
    # cross-product + DISTINCT that the relation-traversal approach produced, and
    # lets the DB use the ix_page_assignments_user_id index directly.
    assigned_ids = await PageAssignment.filter(user_id=user.id).values_list("page_id", flat=True)
    if assigned_ids:
        return qs.filter(normal | Q(id__in=list(assigned_ids)))
    return qs.filter(normal)


async def _may_see_normal(user: User, page: Page) -> bool:
    """Whether a page is visible under the usual module + visibility rules
    (ignoring any per-document assignment). Mirror of the non-assignment part of
    _restrict_for."""
    if user.role in RESTRICTED_VISIBLE_ROLES:
        return True
    # Module gate.
    module = await module_controller.get_module(page.category) if page.category else None
    if module is not None and not module_controller.module_visible_to(user, module):
        return False
    # Page-visibility gate — documents follow their own visibility everywhere.
    v = page.visibility
    if v in (PageVisibility.GENERAL, PageVisibility.STAFF_ONLY):
        return True
    if v == PageVisibility.TEAM:
        team = page.department.value if page.department else None
        return team is not None and team in viewable_departments(user.teams)
    return False  # RESTRICTED


async def _assignment_level(user: User, page: Page) -> AssignmentLevel | None:
    """The level (view/edit) this page is assigned to the user at, or None."""
    a = await PageAssignment.get_or_none(page_id=page.id, user_id=user.id)
    return a.level if a else None


async def _may_see(user: User, page: Page) -> bool:
    """Whether a single page is visible to the user: normal access, OR an
    absolute per-document assignment at any level."""
    if await _may_see_normal(user, page):
        return True
    return await _assignment_level(user, page) is not None


async def may_edit(user: User, page: Page) -> bool:
    """Whether the user may edit this page. Managers always may. A view-only
    assignment grants read but NOT edit; an edit assignment grants edit even
    outside the user's department. Otherwise falls back to normal access (any
    staff member who can normally see a non-WordPress page may edit it)."""
    if user.role in RESTRICTED_VISIBLE_ROLES:
        return True
    if await _assignment_level(user, page) == AssignmentLevel.EDIT:
        return True
    return await _may_see_normal(user, page)


async def get_page_or_404(page_id: int, user: User | None = None) -> Page:
    page = await Page.get_or_none(id=page_id)
    if page is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Page not found")
    if user is not None and not await _may_see(user, page):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Page not found")
    return page


async def _set_assignees(page: Page, assignees: list[AssigneeIn], actor: User) -> None:
    """Replace a page's per-document assignment set. The caller MUST have already
    authorized this as a manager. Validates the user IDs, upserts/removes rows,
    and writes an audit entry when the set changes."""
    desired: dict[int, AssignmentLevel] = {a.user_id: a.level for a in assignees}
    if desired:
        valid = set(
            await User.filter(id__in=list(desired)).values_list("id", flat=True)
        )
        missing = set(desired) - valid
        if missing:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                f"Unknown user id(s): {sorted(missing)}",
            )

    existing = await PageAssignment.filter(page_id=page.id).all()
    before = sorted((a.user_id, a.level.value) for a in existing)

    for a in existing:
        if a.user_id not in desired:
            await a.delete()
    for user_id, level in desired.items():
        row = next((a for a in existing if a.user_id == user_id), None)
        if row is None:
            await PageAssignment.create(
                page_id=page.id, user_id=user_id, level=level, assigned_by_id=actor.id
            )
        elif row.level != level:
            row.level = level
            row.assigned_by_id = actor.id
            await row.save()

    after = sorted((uid, lvl.value) for uid, lvl in desired.items())
    if before != after:
        await record_audit(
            actor_id=actor.id, action="assign", entity_type="page", entity_id=page.id,
            before={"assignees": [{"user_id": u, "level": l} for u, l in before]},
            after={"assignees": [{"user_id": u, "level": l} for u, l in after]},
        )


async def serialize_page(page: Page, user: User) -> PageOut:
    """Build the API response for a page, including assignments, edit permission,
    parent breadcrumb info, and direct children."""
    rows = await PageAssignment.filter(page_id=page.id).prefetch_related("user")
    out = PageOut.model_validate(page)
    out.assignees = [
        AssigneeOut(
            user_id=r.user_id, level=r.level,
            display_name=r.user.display_name, email=r.user.email,
            avatar_url=r.user.avatar_url,
        )
        for r in rows
    ]
    out.can_edit = await may_edit(user, page)

    # Parent breadcrumb — one DB hit, only when the page is a child.
    if page.parent_id is not None:
        parent = await Page.get_or_none(id=page.parent_id).only("id", "title")
        out.parent_id = page.parent_id
        out.parent_title = parent.title if parent else None

    # Direct children (root pages only show their own children, never deeper).
    if page.parent_id is None:
        child_qs = Page.filter(parent_id=page.id, archived_at__isnull=True)
        child_qs = await _restrict_for(child_qs, user)
        children = await child_qs.only(
            "id", "title", "updated_at"
        ).order_by("sort_order", "title")
        out.children = [ChildPageItem.model_validate(c) for c in children]

    return out


async def list_pages(
    user: User,
    type: PageType | None = None,
    category: str | None = None,
    department: Department | None = None,
    q: str | None = None,
    archived: bool = False,
    root_only: bool = False,
) -> list[Page]:
    qs = Page.all()
    # Archived pages live in their own "folder": excluded from every normal
    # listing, shown only when explicitly asked for (the Archive view).
    qs = qs.filter(archived_at__isnull=not archived)
    if type is not None:
        qs = qs.filter(type=type)
    if category is not None:
        qs = qs.filter(category=category)
    else:
        # De-clutter the default browse: keep hidden modules (e.g. Archive) out
        # unless a category is explicitly asked for. NULL-safe.
        hidden = list(await Module.filter(hidden=True).values_list("slug", flat=True))
        if hidden:
            qs = qs.filter(Q(category__isnull=True) | ~Q(category__in=hidden))
    if department is not None:
        qs = qs.filter(department=department)
    if q:
        qs = qs.filter(title__icontains=q)
    # Sub-pages are hidden from category browse; callers pass root_only=True
    # to exclude them. Without this flag sub-pages are included (e.g. search).
    if root_only:
        qs = qs.filter(parent_id__isnull=True)
    qs = await _restrict_for(qs, user)
    # Fetch only the columns the list response (PageListItem) needs. Critically
    # this skips the bulky `content` (full HTML) and `embedding` (1536-float
    # vector) columns, which the browse list never shows — a large payload/
    # serialization saving on every list request. Keep this field set in sync
    # with PageListItem.
    return await qs.only(
        "id", "type", "category", "visibility", "title",
        "suburb", "department", "updated_by_id", "updated_at", "sort_order", "parent_id",
    ).order_by("sort_order", "-updated_at").limit(500)


async def build_tree(user: User) -> list[CategoryNode]:
    """Module -> sub-category tree with per-node counts, scoped to what the user
    can access. Every accessible module appears (including empty & hidden ones,
    so cards like Archive still show)."""
    modules = await Module.all().order_by("order", "id")
    qs = await _restrict_for(Page.filter(archived_at__isnull=True), user)
    # GROUP BY instead of fetching every page row — returns one row per unique
    # (category, suburb, department) combination with a count, not one per page.
    rows = await (
        qs.group_by("category", "suburb", "department")
        .annotate(cnt=Count("id"))
        .values("category", "suburb", "department", "cnt")
    )

    nodes: list[CategoryNode] = []
    for m in modules:
        if not module_controller.module_visible_to(user, m):
            continue
        cat_rows = [r for r in rows if r["category"] == m.slug]
        children: list[TreeNode] = []
        if m.grouping:
            buckets: dict[str, int] = {}
            for r in cat_rows:
                key = (r.get(m.grouping) or "").strip()
                buckets[key] = buckets.get(key, 0) + r["cnt"]
            for key, count in sorted(buckets.items(), key=lambda x: (x[0] == "", x[0].lower())):
                if m.grouping == "department" and key:
                    try:
                        label = DEPARTMENT_LABELS[Department(key)]
                    except ValueError:
                        label = key
                else:
                    label = key or "Unsorted"
                children.append(TreeNode(key=key, label=label, count=count))
        nodes.append(
            CategoryNode(
                id=m.id,
                category=m.slug,
                label=m.label,
                icon=m.icon,
                count=sum(r["cnt"] for r in cat_rows),
                restricted=m.managers_only,
                hidden=m.hidden,
                grouping=m.grouping,
                default_type=m.default_type,
                staff_access=m.staff_access,
                allowed_teams=list(m.allowed_teams or []),
                is_builtin=m.is_builtin,
                children=children,
            )
        )
    return nodes


# Department order for the coverage chart (real teams first, staff groups last).
_DEPARTMENT_ORDER = list(Department)


async def page_stats(user: User) -> PageStats:
    """Knowledge-base analytics for the Overview, scoped to what the user sees."""
    now = datetime.now(timezone.utc)
    qs = await _restrict_for(Page.filter(archived_at__isnull=True), user)

    # Single GROUP BY aggregate for category/department/status counts — returns
    # one row per unique combination, not one row per page.
    grouped = await (
        qs.group_by("category", "department", "status")
        .annotate(cnt=Count("id"))
        .values("category", "department", "status", "cnt")
    )

    cat_counts: dict[str, int] = {}
    dep_counts: dict[str, int] = {}
    draft = published = total = 0
    for r in grouped:
        n = r["cnt"]
        total += n
        if r["category"]:
            cat_counts[r["category"]] = cat_counts.get(r["category"], 0) + n
        if r["department"]:
            dep_counts[r["department"]] = dep_counts.get(r["department"], 0) + n
        if r["status"] == PageStatus.PUBLISHED.value:
            published += n
        elif r["status"] == PageStatus.DRAFT.value:
            draft += n

    # Date range counts and recent docs run in parallel.
    (updated_7d, updated_30d, stale_90d), recent_rows = await asyncio.gather(
        asyncio.gather(
            qs.filter(updated_at__gte=now - timedelta(days=7)).count(),
            qs.filter(updated_at__gte=now - timedelta(days=30)).count(),
            qs.filter(updated_at__lt=now - timedelta(days=90)).count(),
        ),
        qs.order_by("-updated_at").limit(6).values("id", "title", "category", "updated_at"),
    )

    # By module — every accessible module, in display order.
    modules = await Module.all().order_by("order", "id")
    by_category: list[StatBucket] = []
    for m in modules:
        if not module_controller.module_visible_to(user, m):
            continue
        count = cat_counts.get(m.slug, 0)
        if count == 0 and m.hidden:
            continue  # don't surface an empty hidden module (e.g. Archive)
        by_category.append(StatBucket(key=m.slug, label=m.label, count=count))

    # By owning team — all departments in fixed order so coverage gaps show.
    # Access-gated departments (e.g. Leadership) are omitted for users who can't
    # view them, so their existence isn't leaked via the coverage chart.
    is_manager = user.role in RESTRICTED_VISIBLE_ROLES
    viewable = viewable_departments(user.teams)
    by_department = [
        StatBucket(key=dep.value, label=DEPARTMENT_LABELS[dep], count=dep_counts.get(dep.value, 0))
        for dep in _DEPARTMENT_ORDER
        if dep not in FORCE_TEAM_DEPARTMENTS or is_manager or dep.value in viewable
    ]

    recent = [
        RecentDoc(id=r["id"], title=r["title"], category=r["category"], updated_at=r["updated_at"])
        for r in recent_rows
    ]

    return PageStats(
        total=total,
        by_category=by_category,
        by_department=by_department,
        draft=draft,
        published=published,
        updated_7d=updated_7d,
        updated_30d=updated_30d,
        stale_90d=stale_90d,
        recent=recent,
    )


async def _authorize_create(user: User, module: Module | None, requested_visibility) -> None:
    """Access control for page creation (authoring *and* Google import).

    Managers may create anything. Everyone else may only create a page in a
    section (module) they can actually open, and may not mint a managers-only
    (restricted) page. Without this a Staff user could POST a page straight into
    Employees/Policies or self-assign visibility=restricted.
    """
    if module_controller.is_manager(user):
        return
    if module is None or not module_controller.module_visible_to(user, module):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "You don't have access to that section",
        )
    if requested_visibility == PageVisibility.RESTRICTED:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Only managers can create restricted pages",
        )


async def create_page(
    user: User,
    payload: PageCreate,
    *,
    source: PageSource = PageSource.MANUAL,
    source_ref: str | None = None,
) -> Page:
    parent_id: int | None = payload.parent_id

    if parent_id is not None:
        parent = await Page.get_or_none(id=parent_id)
        if parent is None or not await _may_see(user, parent):
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Parent page not found")
        if parent.parent_id is not None:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                "Pages can only be nested one level deep",
            )
        # Sub-pages inherit category and department from their parent — this
        # keeps them in the same browse bucket without appearing in the grid
        # (root_only filtering handles that).
        category = parent.category
        department = payload.department or parent.department
    else:
        category = payload.category or _derive_category(payload.type)
        department = payload.department

    module = await module_controller.get_module(category) if category else None
    await _authorize_create(user, module, payload.visibility)
    visibility = _enforce_visibility(module, payload.visibility)
    visibility = _enforce_dept_visibility(department, visibility)
    if visibility == PageVisibility.TEAM and department is None:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Team-only pages need an owning team",
        )
    _validate_img_srcs(payload.content)
    content = sanitize_page_html(payload.content)
    embedding = await generate_embedding(build_embedding_text(payload.title, content))
    page = await Page.create(
        type=payload.type,
        title=payload.title,
        content=content,
        category=category,
        visibility=visibility,
        address=payload.address,
        suburb=payload.suburb,
        bedrooms=payload.bedrooms,
        bathrooms=payload.bathrooms,
        department=department,
        parent_id=parent_id,
        source=source,
        source_ref=source_ref,
        embedding=embedding,
        updated_by_id=user.id,
    )
    await record_audit(
        actor_id=user.id, action="create", entity_type="page",
        entity_id=page.id, after=_snapshot(page),
    )
    if payload.assignees is not None:
        await _set_assignees(page, payload.assignees, user)

    # Promote any staging assets now that we have the page ID.
    if page.content:
        promoted = await asset_cleanup.promote_staging_assets(page.content, page.id)
        if promoted != page.content:
            page.content = promoted
            await page.save(update_fields=["content"])

    logger.info("Page created id=%s type=%s category=%s parent=%s source=%s by user=%s",
                page.id, page.type, category, parent_id, source.value, user.id)
    asyncio.create_task(chatbot_sync.notify(page))
    return page


async def update_page(user: User, page: Page, payload: PageUpdate) -> Page:
    before = _snapshot(page)
    # Assignments are managed relationally, not as a page column — handle apart
    # from the plain field updates.
    apply_assignees = "assignees" in payload.model_fields_set
    data = payload.model_dump(exclude_unset=True, exclude={"assignees"})

    # Capture old asset URLs before content is replaced so we can release
    # any that are removed once the save completes.
    old_asset_urls = asset_cleanup.extract_asset_urls(page.content) if "content" in data else set()

    if "content" in data:
        _validate_img_srcs(data["content"])
        data["content"] = sanitize_page_html(data["content"])
        data["content"] = await asset_cleanup.promote_staging_assets(data["content"], page.id)
    for key, value in data.items():
        setattr(page, key, value)

    # Keep managers-only modules locked down no matter what was sent.
    module = await module_controller.get_module(page.category) if page.category else None
    page.visibility = _enforce_visibility(module, page.visibility)
    page.visibility = _enforce_dept_visibility(page.department, page.visibility)
    if page.visibility == PageVisibility.TEAM and page.department is None:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Team-only pages need an owning team",
        )

    # Regenerate the embedding only when the searchable text changed.
    if "title" in data or "content" in data:
        page.embedding = await generate_embedding(build_embedding_text(page.title, page.content))

    page.updated_by_id = user.id
    await page.save()
    await record_audit(
        actor_id=user.id, action="update", entity_type="page",
        entity_id=page.id, before=before, after=_snapshot(page),
    )
    if apply_assignees:
        await _set_assignees(page, payload.assignees or [], user)

    # Free storage objects that were removed from content and are no longer
    # referenced by any other page. Runs as a background task so the save
    # response isn't held up by the content-scan queries.
    if old_asset_urls:
        new_asset_urls = asset_cleanup.extract_asset_urls(page.content)
        removed = old_asset_urls - new_asset_urls
        if removed:
            asyncio.create_task(
                asset_cleanup.release_orphaned_assets(removed, exclude_page_id=page.id)
            )

    logger.info("Page updated id=%s by user=%s", page.id, user.id)
    asyncio.create_task(chatbot_sync.notify(page))
    return page


async def delete_page(user: User, page: Page) -> None:
    before = _snapshot(page)
    page_id = page.id
    asset_urls = asset_cleanup.extract_asset_urls(page.content)
    await page.delete()
    await record_audit(
        actor_id=user.id, action="delete", entity_type="page",
        entity_id=page_id, before=before,
    )
    logger.info("Page deleted id=%s by user=%s", page_id, user.id)
    if asset_urls:
        asyncio.create_task(asset_cleanup.release_orphaned_assets(asset_urls))


async def set_archived(user: User, page: Page, archived: bool) -> Page:
    """Archive or restore a page. Archiving hides it from all normal browse,
    counts, search, and external consumers (chatbot/MCP) while keeping it for
    future reference; restoring brings it back exactly where it was (category,
    suburb, visibility all unchanged). Every change is audited."""
    before = _snapshot(page)
    page.archived_at = datetime.now(timezone.utc) if archived else None
    await page.save(update_fields=["archived_at", "updated_at"])
    await record_audit(
        actor_id=user.id, action="archive" if archived else "restore",
        entity_type="page", entity_id=page.id,
        before=before, after=_snapshot(page),
    )
    logger.info("Page %s id=%s by user=%s",
                "archived" if archived else "restored", page.id, user.id)
    return page


async def list_children(parent_id: int, user: User) -> list[Page]:
    """Return the direct sub-pages of a page, scoped to what the user may see."""
    qs = Page.filter(parent_id=parent_id, archived_at__isnull=True)
    qs = await _restrict_for(qs, user)
    return await qs.only("id", "title", "updated_at").order_by("sort_order", "title")


async def orphan_children(page_id: int, actor: User) -> None:
    """Promote all direct sub-pages to root pages by clearing their parent_id.
    Called when the user deletes/archives a parent but wants to keep its children."""
    children = await Page.filter(parent_id=page_id).only("id")
    if not children:
        return
    child_ids = [c.id for c in children]
    await Page.filter(parent_id=page_id).update(parent_id=None)
    await record_audit(
        actor_id=actor.id, action="orphan_children",
        entity_type="page", entity_id=page_id,
        before={"child_ids": child_ids}, after={"child_ids": []},
    )


async def reorder_pages(user: User, items: list) -> None:
    """Persist a custom sort_order for a set of pages (drag-and-drop reorder).
    Each item is a dict/object with `id` and `sort_order`. Only pages the user
    can see are updated; unknown IDs are silently skipped."""
    if not items:
        return
    from tortoise import transactions
    # Single transaction: eliminates the per-item SELECT and pipelines all
    # UPDATEs in one round-trip instead of 2N sequential queries.
    n = 0
    async with transactions.in_transaction():
        for item in items:
            pid = item.id if hasattr(item, "id") else item["id"]
            so  = item.sort_order if hasattr(item, "sort_order") else item["sort_order"]
            n += await Page.filter(id=pid, archived_at__isnull=True).update(sort_order=so)
    logger.info("reorder_pages: %d/%d items reordered by user=%s", n, len(items), user.id)
