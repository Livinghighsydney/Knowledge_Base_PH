"""Migration status schema."""
from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.models.enums import MigrationKind, MigrationState


class CookieUpdate(BaseModel):
    cookie: str  # raw cookie header, e.g. "sessionid=abc123"


class ReformatOneIn(BaseModel):
    ref: str  # a Papyrs page link/slug/id, or our own /knowledge/<id> link/number


class MigrationStatusOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    kind: MigrationKind
    state: MigrationState
    total: int
    processed: int
    created: int
    updated: int
    skipped: int
    failed: int
    duplicates: list
    errors: list
    pending_media: list
    message: str | None
    started_at: datetime | None
    finished_at: datetime | None
