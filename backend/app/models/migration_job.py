"""MigrationJob model — tracks one resumable import run (e.g. Papyrs handbooks).

One row per kind. The background runner reads/updates it so progress survives
restarts and the 'resume' button can continue exactly where it left off.
"""
from tortoise import fields, models

from app.models.enums import MigrationKind, MigrationState


class MigrationJob(models.Model):
    id = fields.IntField(pk=True)
    kind = fields.CharEnumField(MigrationKind, max_length=32, unique=True, index=True)
    state = fields.CharEnumField(MigrationState, max_length=16, default=MigrationState.IDLE)

    # Progress counters
    total = fields.IntField(default=0)
    processed = fields.IntField(default=0)
    created = fields.IntField(default=0)
    updated = fields.IntField(default=0)
    skipped = fields.IntField(default=0)
    failed = fields.IntField(default=0)

    # Human-review surfaces + resilience
    duplicates = fields.JSONField(default=list)  # [{title, page_ids:[...]}]
    errors = fields.JSONField(default=list)       # [{page_id, title, error}]
    pending_media = fields.JSONField(default=list)  # images awaiting re-host if storage off
    message = fields.CharField(max_length=512, null=True)

    started_at = fields.DatetimeField(null=True)
    updated_at = fields.DatetimeField(auto_now=True)
    finished_at = fields.DatetimeField(null=True)

    class Meta:
        table = "migration_jobs"

    def __str__(self) -> str:
        return f"{self.kind} [{self.state}] {self.processed}/{self.total}"
