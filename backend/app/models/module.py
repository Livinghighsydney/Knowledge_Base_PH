"""Module model — user-managed knowledge-base sections ("modules").

Replaces the old fixed `PageCategory` enum as the source of truth for the
browse grid. Every page's `category` column stores a module `slug`. The six
original categories are seeded as protected built-ins (see `builtin` seeding in
module_controller.ensure_builtin_modules); admins can add custom modules and
edit any module's label, icon, ordering, visibility, and access.

Access model (chosen with the client): a module is an *access boundary*.
- Managers (gm/admin/super_admin) can always open every module.
- Staff can open a module only when `staff_access` is true AND, if
  `allowed_teams` is non-empty, they belong to at least one of those teams.
Pages inside a module still carry their own visibility (general/staff_only/
team/restricted), which is what gates the chatbot.
"""
from tortoise import fields, models


class Module(models.Model):
    id = fields.IntField(pk=True)
    # Stable machine key stored on Page.category. For built-ins this equals the
    # old PageCategory value ("properties", "departments", …).
    slug = fields.CharField(max_length=64, unique=True, index=True)
    label = fields.CharField(max_length=120)
    icon = fields.CharField(max_length=40, default="folder")  # curated icon key
    order = fields.IntField(default=100, index=True)

    # Built-ins are protected from deletion (they carry structural behaviour).
    is_builtin = fields.BooleanField(default=False)
    # Sub-grouping used by the browse tree: "suburb" | "department" | None.
    # Only the Properties/Departments built-ins use this; custom modules are flat.
    grouping = fields.CharField(max_length=16, null=True)
    # Page type pre-selected when adding a document here.
    default_type = fields.CharField(max_length=16, default="general")
    # Kept out of the default browse grid unless explicitly requested.
    hidden = fields.BooleanField(default=False)
    # Soft delete: removed from the KB grid entirely (staff never see it;
    # managers still see it dimmed so they can restore). Distinct from `hidden`
    # (which only drops the module's pages from the default search — the card
    # still shows). Built-ins are re-seeded on startup, so they can only ever be
    # soft-removed, never hard-deleted.
    removed = fields.BooleanField(default=False)
    # Papyrs-style page builder layout for this module's landing — a JSON tree of
    # rows → columns → widget blocks (see app/services/layout.py). Null/empty =
    # show the default auto document list.
    layout = fields.JSONField(null=True)

    # ── Access (Role + Team) ────────────────────────────────────────────────
    # Whether Staff (non-managers) may open the module at all.
    staff_access = fields.BooleanField(default=True)
    # If non-empty, staff must belong to one of these teams (Department values).
    # Empty = every staff member (subject to staff_access).
    allowed_teams = fields.JSONField(default=list)

    created_by = fields.ForeignKeyField(
        "models.User", related_name="modules", null=True, on_delete=fields.SET_NULL
    )
    created_at = fields.DatetimeField(auto_now_add=True)
    updated_at = fields.DatetimeField(auto_now=True)

    class Meta:
        table = "modules"
        ordering = ["order", "id"]

    @property
    def managers_only(self) -> bool:
        """A module staff can never open — the new form of "restricted"."""
        return not self.staff_access

    def __str__(self) -> str:
        return f"{self.label} ({self.slug})"
