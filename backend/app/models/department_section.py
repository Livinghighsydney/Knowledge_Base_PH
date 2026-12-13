"""DepartmentSection model — editable display + access overrides for the
department tiles shown inside the Departments module.

Departments are a FIXED taxonomy (`Department` enum) that team membership
(`User.teams`), `Page.department`, cross-team grants and the MCP boundary all
reference by value, so the values themselves can't be renamed or removed at
runtime. This table lets an admin edit how each department *tile* presents
(label, icon), who may open it (staff_access / allowed_teams), and whether it
appears at all (hidden = the "delete" a manager sees — a soft removal, since the
underlying enum value must stay referenceable).

A row is created lazily the first time an admin edits a department; departments
with no row simply fall back to their code defaults (label/icon from the
frontend taxonomy, visible to all staff subject to team membership).
"""
from tortoise import fields, models


class DepartmentSection(models.Model):
    id = fields.IntField(pk=True)
    # The Department enum value this override applies to (e.g. "leasing").
    department = fields.CharField(max_length=32, unique=True, index=True)

    # Display overrides. Null = fall back to the code default on the frontend.
    label = fields.CharField(max_length=120, null=True)
    icon = fields.CharField(max_length=40, null=True)  # curated icon key
    order = fields.IntField(default=100, index=True)

    # Soft delete: hide the tile from the grid without dropping the enum value.
    hidden = fields.BooleanField(default=False)

    # ── Access (Role + Team), same shape as Module ──────────────────────────
    # Managers (gm/admin/super_admin) always see the tile regardless.
    staff_access = fields.BooleanField(default=True)
    # If non-empty, only staff in one of these teams (Department values) see it.
    allowed_teams = fields.JSONField(default=list)

    # Papyrs-style page-builder layout for this department's landing (same JSON
    # shape as Module.layout). Null/empty = show the default document list.
    layout = fields.JSONField(null=True)

    created_by = fields.ForeignKeyField(
        "models.User", related_name="department_sections", null=True,
        on_delete=fields.SET_NULL,
    )
    created_at = fields.DatetimeField(auto_now_add=True)
    updated_at = fields.DatetimeField(auto_now=True)

    class Meta:
        table = "department_sections"
        ordering = ["order", "id"]

    def __str__(self) -> str:
        return f"DepartmentSection({self.department})"
