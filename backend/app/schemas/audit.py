"""Audit-log read schemas."""
from datetime import datetime

from pydantic import BaseModel


class AuditActor(BaseModel):
    id: int
    email: str
    name: str | None = None
    avatar_url: str | None = None


class AuditLogOut(BaseModel):
    id: int
    action: str
    entity_type: str
    entity_id: str | None = None
    before: dict | None = None
    after: dict | None = None
    created_at: datetime
    actor: AuditActor | None = None


class AuditPage(BaseModel):
    items: list[AuditLogOut]
    total: int
    limit: int
    offset: int
