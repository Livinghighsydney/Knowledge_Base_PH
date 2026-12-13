"""Audit controller — read + filter the immutable action trail (managers only)."""
from datetime import datetime

from tortoise.expressions import Q

from app.models.audit_log import AuditLog
from app.models.user import User
from app.schemas.audit import AuditActor, AuditLogOut, AuditPage

MAX_LIMIT = 200


def serialize_entry(entry: AuditLog) -> AuditLogOut:
    """Shape one AuditLog row. Expects `actor` prefetched (may be None)."""
    # `actor` is a nullable FK; once prefetched, Tortoise puts the related
    # object (or None) on the attribute.
    actor_obj = getattr(entry, "actor", None)
    actor = (
        AuditActor(
            id=actor_obj.id,
            email=actor_obj.email,
            name=actor_obj.display_name,
            avatar_url=actor_obj.avatar_url,
        )
        if isinstance(actor_obj, User)
        else None
    )
    return AuditLogOut(
        id=entry.id,
        action=entry.action,
        entity_type=entry.entity_type,
        entity_id=entry.entity_id,
        before=entry.before,
        after=entry.after,
        created_at=entry.created_at,
        actor=actor,
    )


async def list_audit(
    *,
    actor_id: int | None = None,
    action: str | None = None,
    entity_type: str | None = None,
    search: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    limit: int = 50,
    offset: int = 0,
) -> AuditPage:
    limit = max(1, min(limit, MAX_LIMIT))
    offset = max(0, offset)

    query = AuditLog.all()
    if actor_id is not None:
        query = query.filter(actor_id=actor_id)
    if action:
        query = query.filter(action=action)
    if entity_type:
        query = query.filter(entity_type=entity_type)
    if date_from is not None:
        query = query.filter(created_at__gte=date_from)
    if date_to is not None:
        query = query.filter(created_at__lte=date_to)
    if search:
        s = search.strip()
        query = query.filter(
            Q(entity_id__icontains=s)
            | Q(action__icontains=s)
            | Q(actor__email__icontains=s)
        )

    total = await query.count()
    rows = (
        await query.order_by("-created_at", "-id")
        .offset(offset)
        .limit(limit)
        .prefetch_related("actor")
    )
    return AuditPage(
        items=[serialize_entry(r) for r in rows],
        total=total,
        limit=limit,
        offset=offset,
    )
