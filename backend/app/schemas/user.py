"""User request/response schemas."""
from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.enums import Department, UserRole


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    first_name: str | None = None
    last_name: str | None = None
    full_name: str | None = None
    username: str | None = None
    avatar_url: str | None = None
    display_name: str | None = None
    role: UserRole
    teams: list[Department] = []
    onboarding_seen_role: str | None = None
    is_active: bool
    created_at: datetime


class ProfileUpdate(BaseModel):
    """Self-service profile edit (PATCH /users/me). All fields optional; only
    provided ones are changed. Send empty string to clear username/avatar."""
    first_name: str | None = Field(default=None, max_length=80)
    last_name: str | None = Field(default=None, max_length=80)
    username: str | None = Field(default=None, max_length=150)
    avatar_url: str | None = Field(default=None, max_length=512)


class InviteCreate(BaseModel):
    email: EmailStr
    role: UserRole = UserRole.STAFF
    teams: list[Department] = []


class InviteOut(BaseModel):
    """Returned to the admin so they can send (or copy) the invite link."""
    email: EmailStr
    role: UserRole
    teams: list[Department] = []
    invite_token: str
    invite_expires_at: datetime
    email_sent: bool = False


class RoleUpdate(BaseModel):
    role: UserRole


class TeamsUpdate(BaseModel):
    teams: list[Department] = []
