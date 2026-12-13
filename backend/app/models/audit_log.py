"""AuditLog model — one row per mutating action (actor, before, after)."""
from tortoise import fields, models


class AuditLog(models.Model):
    id = fields.IntField(pk=True)
    actor = fields.ForeignKeyField(
        "models.User", related_name="audit_logs", null=True, on_delete=fields.SET_NULL
    )
    action = fields.CharField(max_length=64)        # e.g. "create", "update", "delete"
    entity_type = fields.CharField(max_length=64)   # e.g. "user", "document"
    entity_id = fields.CharField(max_length=64, null=True)
    before = fields.JSONField(null=True)
    after = fields.JSONField(null=True)
    created_at = fields.DatetimeField(auto_now_add=True)

    class Meta:
        table = "audit_logs"

    def __str__(self) -> str:
        return f"{self.action} {self.entity_type}#{self.entity_id}"
