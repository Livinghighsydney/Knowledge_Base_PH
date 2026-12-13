"""Page model — the core knowledge-store record.

Replaces the earlier generic `Document`. Every piece of content — building
pages, department pages, general pages, Google-imported, and WordPress-synced —
ends up as a Page, so the chat widget and dashboard deal with one shape.

Note on `embedding`: kept as a nullable JSON column for now. The pgvector
`vector` column + ANN index + similarity search are added with the Chat/RAG
module (where embeddings are actually generated and queried).
"""
from tortoise import fields, models

from app.models.enums import (
    Department,
    PageSource,
    PageStatus,
    PageType,
    PageVisibility,
)


class Page(models.Model):
    id = fields.IntField(pk=True)
    type = fields.CharEnumField(PageType, max_length=16, index=True)
    title = fields.CharField(max_length=512)
    content = fields.TextField(null=True)  # rich text / HTML

    # Top-level browse bucket — stores a Module.slug (see app/models/module.py).
    # Built-in slugs match the old PageCategory values ("properties", …); custom
    # modules add their own. Nullable for un-sorted/legacy rows.
    category = fields.CharField(max_length=64, null=True, index=True)

    # RAG gate: the chatbot may only ever retrieve status=published AND
    # visibility=general. Migrated content lands as draft; staff-only content
    # (e.g. employee profiles) is never retrievable, even once published.
    status = fields.CharEnumField(PageStatus, max_length=16, default=PageStatus.PUBLISHED, index=True)
    visibility = fields.CharEnumField(
        PageVisibility, max_length=16, default=PageVisibility.GENERAL, index=True
    )

    embedding = fields.JSONField(null=True)  # regenerated on publish (see module note)

    # Building-specific (nullable unless type == building)
    address = fields.CharField(max_length=512, null=True)
    suburb = fields.CharField(max_length=255, null=True, index=True)
    bedrooms = fields.IntField(null=True)
    bathrooms = fields.IntField(null=True)

    # Owning department — a fixed-taxonomy category on EVERY page type. For a
    # department-type page this is its identity; elsewhere it's the owning team.
    department = fields.CharEnumField(Department, max_length=16, null=True, index=True)

    # Archive: when set, the page is archived — kept for future reference/restore
    # but hidden from normal browse, counts, search, and every external consumer
    # (chatbot / MCP). Null = active. Used for property handbooks we no longer
    # manage: archive instead of deleting, restore if we take the property back.
    archived_at = fields.DatetimeField(null=True, index=True)

    # Provenance
    source = fields.CharEnumField(PageSource, max_length=16, default=PageSource.MANUAL)
    source_ref = fields.CharField(max_length=512, null=True)  # google doc id / wp id

    updated_by = fields.ForeignKeyField(
        "models.User", related_name="pages", null=True, on_delete=fields.SET_NULL
    )
    # Nested pages — one level deep. A root page has parent=None; a sub-page
    # points at its parent. Deleting the parent orphans children (SET NULL) rather
    # than cascading, so content is never silently destroyed.
    parent = fields.ForeignKeyField(
        "models.Page", related_name=False, null=True, on_delete=fields.SET_NULL
    )
    # Manual sort order within a category/department — set by drag-and-drop in
    # the KB grid. Null = no custom order (falls back to updated_at desc).
    sort_order = fields.IntField(null=True)

    created_at = fields.DatetimeField(auto_now_add=True)
    updated_at = fields.DatetimeField(auto_now=True)

    class Meta:
        table = "pages"
        # One page per external source item — makes duplicate imports impossible
        # even with concurrent workers/re-runs. (NULL source_ref rows, i.e. manual
        # pages, are exempt: Postgres treats NULLs as distinct.)
        unique_together = (("source", "source_ref"),)

    def __str__(self) -> str:
        return f"[{self.type}] {self.title}"
