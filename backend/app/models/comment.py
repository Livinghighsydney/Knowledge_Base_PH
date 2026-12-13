"""Comment model — threaded comments on module and department pages.

Each comment is tied to an entity (module or department section) via
`entity_type` + `entity_id` rather than separate FK columns, so the same
table covers both entity kinds without schema changes when new entity types
are added.
"""
from tortoise import fields, models


class Comment(models.Model):
    id = fields.IntField(pk=True)
    # "module" | "department"
    entity_type = fields.CharField(max_length=32)
    # module id (int as string) or Department enum value (e.g. "leasing")
    entity_id = fields.CharField(max_length=64)
    author = fields.ForeignKeyField(
        "models.User", related_name="comments", on_delete=fields.CASCADE
    )
    content = fields.TextField()
    created_at = fields.DatetimeField(auto_now_add=True)
    updated_at = fields.DatetimeField(auto_now=True)

    class Meta:
        table = "comments"
        ordering = ["created_at"]

    def __str__(self) -> str:
        return f"Comment({self.entity_type}/{self.entity_id} by user {self.author_id})"
