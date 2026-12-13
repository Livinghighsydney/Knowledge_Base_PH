"""Invitation token generation + expiry."""
import secrets
from datetime import datetime, timedelta, timezone

from app.core.config import settings


def generate_invite_token() -> str:
    """A URL-safe, unguessable token for an invitation link."""
    return secrets.token_urlsafe(32)


def invite_expiry() -> datetime:
    """Absolute expiry timestamp for a new invite."""
    return datetime.now(timezone.utc) + timedelta(hours=settings.invite_token_expire_hours)


def generate_reset_token() -> str:
    """A URL-safe, unguessable token for a password-reset link."""
    return secrets.token_urlsafe(32)


def reset_expiry() -> datetime:
    """Absolute expiry timestamp for a new password-reset token (short-lived)."""
    return datetime.now(timezone.utc) + timedelta(hours=settings.reset_token_expire_hours)
