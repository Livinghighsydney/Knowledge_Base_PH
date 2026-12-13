"""PageAssignment — a per-document access grant to a specific user.

A manager can assign a page to specific user(s); an assigned user can access
that one page regardless of the usual module/visibility/department rules
(an ABSOLUTE grant), at the granted `level` (view or edit). This is the
escape-hatch behind "…or assigned to them" in the Departments-section rule.

Stored relationally (not as a JSON blob on Page) so access enforcement is a
clean SQL join in page_controller._restrict_for rather than fragile JSON
matching — important because this gates security.
"""
from tortoise import fields, models

from app.models.enums import AssignmentLevel


class PageAssignment(models.Model):
    id = fields.IntField(pk=True)
    page = fields.ForeignKeyField(
        "models.Page", related_name="assignments", on_delete=fields.CASCADE
    )
    user = fields.ForeignKeyField(
        "models.User", related_name="page_assignments", on_delete=fields.CASCADE
    )
    level = fields.CharEnumField(
        AssignmentLevel, max_length=8, default=AssignmentLevel.VIEW
    )
    # Who granted the assignment (managers only). Null-safe on user deletion.
    assigned_by = fields.ForeignKeyField(
        "models.User", related_name="assignments_made", null=True,
        on_delete=fields.SET_NULL,
    )
    created_at = fields.DatetimeField(auto_now_add=True)

    class Meta:
        table = "page_assignments"
        # One assignment row per (page, user) — the level is updated in place.
        unique_together = (("page", "user"),)

    def __str__(self) -> str:
        return f"assign(page={self.page_id}, user={self.user_id}, {self.level})"
