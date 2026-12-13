"""User model — Admin/Staff accounts with a pending-invite lifecycle.

An invited user is created inactive with an invite token and no password; they
become active once they accept the invite and set their password.
"""
from tortoise import fields, models

from app.models.enums import UserRole


class User(models.Model):
    id = fields.IntField(pk=True)
    email = fields.CharField(max_length=255, unique=True, index=True)

    # Set by the invitee when they accept the invite. Null for accounts created
    # before names were collected. Used for display (e.g. the chat/team feature).
    first_name = fields.CharField(max_length=80, null=True)
    last_name = fields.CharField(max_length=80, null=True)

    # Self-service profile: an optional unique handle and an avatar image URL
    # (stored in object storage, same as editor media). Both edited from Settings.
    username = fields.CharField(max_length=150, unique=True, null=True)
    avatar_url = fields.CharField(max_length=512, null=True)

    # Null until the invitee accepts and sets a password.
    hashed_password = fields.CharField(max_length=255, null=True)
    role = fields.CharEnumField(UserRole, max_length=16, default=UserRole.STAFF)

    # Team memberships (Department enum values). Drives access to team-scoped
    # pages: a staff member sees a visibility=team page only if the page's
    # owning team is in this list. Managers see all teams regardless.
    teams = fields.JSONField(default=list)

    # Onboarding guide: the authority role for which this user last completed
    # (or skipped) the in-app guided tour. The guide auto-launches whenever this
    # differs from the current `role` — so it fires on first login (null) and
    # again automatically after a role change (old role != new role).
    onboarding_seen_role = fields.CharField(max_length=16, null=True)

    # Invitation lifecycle
    is_active = fields.BooleanField(default=False)
    invite_token = fields.CharField(max_length=255, null=True, index=True)
    invite_expires_at = fields.DatetimeField(null=True)

    # Password-reset lifecycle (Forgot password). A short-lived, single-use token
    # emailed to the user; cleared once the password is set. Separate from the
    # invite token so a reset never interferes with a pending invitation.
    reset_token = fields.CharField(max_length=255, null=True, index=True)
    reset_expires_at = fields.DatetimeField(null=True)
    invited_by = fields.ForeignKeyField(
        "models.User", related_name="invitees", null=True, on_delete=fields.SET_NULL
    )

    created_at = fields.DatetimeField(auto_now_add=True)
    updated_at = fields.DatetimeField(auto_now=True)

    class Meta:
        table = "users"

    @property
    def full_name(self) -> str | None:
        name = " ".join(p for p in (self.first_name, self.last_name) if p)
        return name or None

    @property
    def display_name(self) -> str:
        """Best label for the user: username, then full name, then email."""
        return self.username or self.full_name or self.email

    def __str__(self) -> str:
        return f"{self.email} ({self.role})"
