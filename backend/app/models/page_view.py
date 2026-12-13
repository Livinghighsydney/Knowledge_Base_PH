"""PageView — tracks which user opened which page and for how long."""
from tortoise import fields, models


class PageView(models.Model):
    id = fields.IntField(pk=True)
    page = fields.ForeignKeyField(
        "models.Page", related_name="views", on_delete=fields.CASCADE
    )
    user = fields.ForeignKeyField(
        "models.User", related_name="page_views", on_delete=fields.CASCADE
    )
    viewed_at = fields.DatetimeField(auto_now_add=True, index=True)
    duration_sec = fields.IntField(null=True)

    class Meta:
        table = "page_views"
