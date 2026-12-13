"""Analytics controller — page view tracking and dashboard summary."""
from __future__ import annotations

import asyncio
import logging
import time
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from app.core.config import settings
from app.models.enums import PageVisibility
from app.models.module import Module
from app.models.page import Page
from app.models.page_view import PageView
from app.models.user import User
from app.schemas.analytics import (
    AnalyticsSummary,
    FeedItem,
    FeedPage,
    FeedUser,
    HeatData,
    KpiOut,
    ModuleViews,
    PersonOut,
    RecordViewIn,
    TopDoc,
    TrendPoint,
    UntouchedDoc,
)

logger = logging.getLogger(__name__)

# Emails excluded from analytics entirely (dev accounts). Set via the
# ANALYTICS_EXCLUDED_EMAILS env var (comma-separated); empty by default.
EXCLUDED_EMAILS: frozenset[str] = settings.analytics_excluded_emails_set
VIEW_RETENTION_DAYS = 30

# Rate-limit the purge to once per hour — it fires as a background task on
# every record_view call but the check is cheap so it won't block anything.
_last_purge_at: float = 0.0
_PURGE_INTERVAL = 3600.0  # seconds

# Region time zone (APP_TIMEZONE) for hour/day buckets and off-hours.
LOCAL_TZ = ZoneInfo(settings.app_timezone)
_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
           "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def _local(dt: datetime) -> datetime:
    return dt.astimezone(LOCAL_TZ)


def _is_off_hours(dt: datetime) -> bool:
    h = _local(dt).hour
    return h < 7 or h >= 21


def _local_hour(dt: datetime) -> int:
    return _local(dt).hour


def _local_dow(dt: datetime) -> int:
    """Day-of-week in local (region) time, matching JS getDay(): 0=Sun … 6=Sat."""
    return _local(dt).isoweekday() % 7


async def _purge_old_views() -> None:
    """Delete page_view rows older than VIEW_RETENTION_DAYS. Best-effort."""
    global _last_purge_at
    now = time.monotonic()
    if now - _last_purge_at < _PURGE_INTERVAL:
        return
    _last_purge_at = now
    try:
        cutoff = datetime.now(tz=timezone.utc) - timedelta(days=VIEW_RETENTION_DAYS)
        # Tortoise's QuerySet.delete() returns an int row count (not a tuple) —
        # unpacking it raised after the delete and logged a bogus "purge failed".
        deleted = await PageView.filter(viewed_at__lt=cutoff).delete()
        if deleted:
            logger.info("Analytics purge: removed %d page_view rows older than %d days",
                        deleted, VIEW_RETENTION_DAYS)
    except Exception as exc:  # noqa: BLE001
        logger.warning("Analytics purge failed: %s", exc)


async def record_view(user: User, payload: RecordViewIn) -> None:
    """Persist one page view. Silently skips excluded users and missing pages."""
    if user.email in EXCLUDED_EMAILS:
        return
    page = await Page.get_or_none(id=payload.page_id)
    if page is None:
        return
    await PageView.create(page=page, user=user, duration_sec=payload.duration_sec)
    asyncio.create_task(_purge_old_views())


async def get_summary(range_days: int) -> AnalyticsSummary:
    # Start of the range at LOCAL midnight (not UTC midnight), so "Today"
    # covers the whole local day.
    since = (
        datetime.now(tz=LOCAL_TZ)
        .replace(hour=0, minute=0, second=0, microsecond=0)
        - timedelta(days=range_days - 1)
    )

    # Load everything we need in bulk up-front.
    raw_views = (
        await PageView.filter(viewed_at__gte=since)
        .select_related("page", "user")
        .order_by("-viewed_at")
        .all()
    )
    views = [v for v in raw_views if v.user.email not in EXCLUDED_EMAILS]

    all_users = (
        await User.filter(is_active=True)
        .exclude(email__in=list(EXCLUDED_EMAILS))
        .all()
    )
    all_pages = await Page.all()
    modules = await Module.all()

    page_map = {p.id: p for p in all_pages}
    module_map = {m.slug: m.label for m in modules}

    # ── KPIs ──────────────────────────────────────────────────────────────────
    viewed_ids = {v.page_id for v in views}
    active_uids = {v.user_id for v in views}
    n_sensitive = sum(
        1 for v in views if v.page.visibility == PageVisibility.RESTRICTED
    )
    n_off_hours = sum(1 for v in views if _is_off_hours(v.viewed_at))

    kpis = KpiOut(
        views=len(views),
        active_users=len(active_uids),
        total_users=len(all_users),
        docs_opened=len(viewed_ids),
        sensitive_views=n_sensitive,
        off_hours_views=n_off_hours,
    )

    # ── Trend ─────────────────────────────────────────────────────────────────
    if range_days == 1:
        hour_map: dict[int, int] = defaultdict(int)
        for v in views:
            hour_map[_local_hour(v.viewed_at)] += 1
        trend = [
            TrendPoint(label=f"{h}:00", views=hour_map.get(h, 0))
            for h in range(24)
        ]
    else:
        day_map: dict[str, int] = {}
        for i in range(range_days - 1, -1, -1):
            # Local dates, so the buckets match the local-date keys below.
            d = (datetime.now(tz=LOCAL_TZ) - timedelta(days=i)).date()
            day_map[d.isoformat()] = 0
        for v in views:
            day_key = _local(v.viewed_at).date().isoformat()
            if day_key in day_map:
                day_map[day_key] += 1
        trend = []
        for k, cnt in day_map.items():
            dt = datetime.fromisoformat(k)
            trend.append(TrendPoint(
                label=f"{dt.day} {_MONTHS[dt.month - 1]}",
                views=cnt,
            ))

    # ── Top docs ──────────────────────────────────────────────────────────────
    doc_agg: dict[int, dict] = defaultdict(lambda: {"views": 0, "people": set()})
    for v in views:
        doc_agg[v.page_id]["views"] += 1
        doc_agg[v.page_id]["people"].add(v.user_id)

    top_docs = sorted(
        [
            TopDoc(
                id=pid,
                title=page_map[pid].title,
                category=page_map[pid].category,
                module_label=module_map.get(page_map[pid].category or ""),
                views=d["views"],
                people=len(d["people"]),
                sensitive=page_map[pid].visibility == PageVisibility.RESTRICTED,
            )
            for pid, d in doc_agg.items()
            if pid in page_map
        ],
        key=lambda x: x.views,
        reverse=True,
    )[:8]

    # ── Views by module ───────────────────────────────────────────────────────
    mod_counts: dict[str, int] = defaultdict(int)
    for v in views:
        p = page_map.get(v.page_id)
        if p and p.category:
            mod_counts[p.category] += 1

    by_module = sorted(
        [
            ModuleViews(
                slug=slug,
                label=module_map.get(slug, slug),
                views=cnt,
            )
            for slug, cnt in mod_counts.items()
        ],
        key=lambda m: m.views,
        reverse=True,
    )

    # ── Heatmap ───────────────────────────────────────────────────────────────
    grid = [[0] * 24 for _ in range(7)]
    for v in views:
        grid[_local_dow(v.viewed_at)][_local_hour(v.viewed_at)] += 1
    heat_max = max(1, max(c for row in grid for c in row))
    heat = HeatData(data=grid, max=heat_max)

    # ── People ────────────────────────────────────────────────────────────────
    user_data: dict[int, dict] = {}
    for u in all_users:
        user_data[u.id] = {
            "user": u,
            "views": 0,
            "docs": set(),
            "sensitive_views": 0,
            "mod_counts": defaultdict(int),
            "last_seen": None,
        }

    for v in views:
        d = user_data.get(v.user_id)
        if d is None:
            continue
        d["views"] += 1
        d["docs"].add(v.page_id)
        if v.page.visibility == PageVisibility.RESTRICTED:
            d["sensitive_views"] += 1
        p = page_map.get(v.page_id)
        if p and p.category:
            d["mod_counts"][p.category] += 1
        if d["last_seen"] is None or v.viewed_at > d["last_seen"]:
            d["last_seen"] = v.viewed_at

    people: list[PersonOut] = []
    for uid, d in user_data.items():
        u = d["user"]
        top_module = None
        if d["mod_counts"]:
            top_slug = max(d["mod_counts"], key=lambda k: d["mod_counts"][k])
            top_module = module_map.get(top_slug, top_slug)
        people.append(PersonOut(
            id=u.id,
            name=u.full_name,
            email=u.email,
            role=str(u.role.value),
            avatar_url=u.avatar_url,
            views=d["views"],
            docs=len(d["docs"]),
            sensitive_views=d["sensitive_views"],
            top_module=top_module,
            last_seen=d["last_seen"],
        ))

    people.sort(key=lambda p: p.views, reverse=True)

    # ── Activity feed ─────────────────────────────────────────────────────────
    feed: list[FeedItem] = []
    for v in views[:60]:
        p = page_map.get(v.page_id)
        if p is None:
            continue
        u = v.user
        feed.append(FeedItem(
            id=v.id,
            user=FeedUser(
                id=u.id,
                name=u.full_name,
                email=u.email,
                avatar_url=u.avatar_url,
            ),
            page=FeedPage(
                id=p.id,
                title=p.title,
                category=p.category,
                module_label=module_map.get(p.category or ""),
                sensitive=p.visibility == PageVisibility.RESTRICTED,
            ),
            viewed_at=v.viewed_at,
            duration_sec=v.duration_sec,
            off_hours=_is_off_hours(v.viewed_at),
        ))

    # ── Untouched docs ────────────────────────────────────────────────────────
    untouched = [
        UntouchedDoc(
            id=p.id,
            title=p.title,
            category=p.category,
            module_label=module_map.get(p.category or ""),
        )
        for p in all_pages
        if p.id not in viewed_ids
        and p.archived_at is None
        and p.category not in (None, "archive")
    ][:40]

    return AnalyticsSummary(
        range=range_days,
        kpis=kpis,
        trend=trend,
        top_docs=top_docs,
        by_module=by_module,
        heat=heat,
        people=people,
        feed=feed,
        untouched=untouched,
    )
