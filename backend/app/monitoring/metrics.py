import asyncio
from datetime import datetime, timedelta, timezone

from tortoise.functions import Count

from app.models.audit_log import AuditLog
from app.models.enums import PageSource, PageType
from app.models.page import Page
from app.models.user import User


async def collect() -> dict:
    now = datetime.now(timezone.utc)
    week_ago = now - timedelta(days=7)

    total_pages, total_users, recent_events = await asyncio.gather(
        Page.all().count(),
        User.filter(is_active=True).count(),
        AuditLog.filter(created_at__gte=week_ago).count(),
    )

    pages_by_type = {
        pt.value: await Page.filter(type=pt).count()
        for pt in PageType
    }

    pages_by_source = {
        src.value: await Page.filter(source=src).count()
        for src in PageSource
    }

    top_actors = await (
        AuditLog
        .filter(created_at__gte=week_ago, actor_id__isnull=False)
        .annotate(count=Count("id"))
        .group_by("actor_id")
        .order_by("-count")
        .limit(5)
        .values("actor_id", "count")
    )

    action_breakdown = await (
        AuditLog
        .filter(created_at__gte=week_ago)
        .annotate(count=Count("id"))
        .group_by("action")
        .order_by("-count")
        .values("action", "count")
    )

    return {
        "collected_at": now.isoformat(),
        "totals": {
            "pages": total_pages,
            "active_users": total_users,
        },
        "last_7_days": {
            "audit_events": recent_events,
            "by_action": {row["action"]: row["count"] for row in action_breakdown},
            "top_actors": top_actors,
        },
        "pages_by_type": pages_by_type,
        "pages_by_source": pages_by_source,
    }
