"""RefreshToken model — server-side record of issued refresh tokens.

Only the `jti` is stored (never the token itself). Rotation revokes the old
row and issues a new one; a presented-but-revoked jti signals reuse/theft.
"""
from tortoise import fields, models


class RefreshToken(models.Model):
    id = fields.IntField(pk=True)
    user = fields.ForeignKeyField(
        "models.User", related_name="refresh_tokens", on_delete=fields.CASCADE
    )
    jti = fields.CharField(max_length=64, unique=True, index=True)
    expires_at = fields.DatetimeField()
    revoked = fields.BooleanField(default=False)
    created_at = fields.DatetimeField(auto_now_add=True)

    class Meta:
        table = "refresh_tokens"

    def __str__(self) -> str:
        return f"RefreshToken(user={self.user_id}, revoked={self.revoked})"
