"""Auth controller — login, invite acceptance, refresh rotation, logout."""
import asyncio
import time
from datetime import datetime, timezone

import jwt
from fastapi import HTTPException, status

from app.core.config import settings
from app.core.logging import get_logger
from app.core.security.invites import generate_reset_token, reset_expiry
from app.core.security.password import dummy_verify, hash_password, verify_password
from app.core.security.tokens import (
    REFRESH,
    create_access_token,
    create_refresh_token,
    decode_token,
    new_jti,
    refresh_expiry,
)
from app.models.refresh_token import RefreshToken
from app.models.user import User
from app.schemas.auth import (
    AcceptInviteRequest, ChangePasswordRequest, ForgotPasswordRequest,
    RefreshRequest, ResetPasswordRequest, TokenResponse,
)
from app.services import email_service
from app.services.audit_service import record_audit

logger = get_logger(__name__)


# Expired refresh-token rows used to accumulate forever (~98% of the table).
# Prune them at most once an hour, piggy-backing on token issuance. Only rows
# whose JWT has already EXPIRED are removed — those can never be presented
# successfully again (decode fails on `exp` first). Revoked-but-unexpired rows
# are kept on purpose: refresh() relies on them for token-reuse detection.
_TOKEN_PURGE_INTERVAL = 3600.0  # seconds
_last_token_purge_at: float = 0.0


async def _purge_expired_refresh_tokens() -> None:
    global _last_token_purge_at
    now = time.monotonic()
    if _last_token_purge_at and now - _last_token_purge_at < _TOKEN_PURGE_INTERVAL:
        return
    _last_token_purge_at = now
    try:
        deleted = await RefreshToken.filter(expires_at__lt=datetime.now(timezone.utc)).delete()
        if deleted:
            logger.info("Refresh-token purge: removed %d expired row(s)", deleted)
    except Exception as exc:  # noqa: BLE001 — housekeeping must never break login
        logger.warning("Refresh-token purge failed: %s", exc)


async def _issue_tokens(user: User) -> TokenResponse:
    """Mint an access token + a tracked refresh token for a user."""
    jti = new_jti()
    await RefreshToken.create(user_id=user.id, jti=jti, expires_at=refresh_expiry())
    asyncio.create_task(_purge_expired_refresh_tokens())
    return TokenResponse(
        access_token=create_access_token(user.id, user.role.value),
        refresh_token=create_refresh_token(user.id, jti),
    )


async def login(email: str, password: str) -> TokenResponse:
    user = await User.get_or_none(email__iexact=email)
    if user is None or not user.is_active or not user.hashed_password:
        # Burn equivalent bcrypt time so a missing/inactive account is
        # indistinguishable from a wrong password (no email enumeration oracle).
        dummy_verify(password)
        logger.info("Login failed for %s (no active account)", email)
        raise _invalid_credentials()
    if not verify_password(password, user.hashed_password):
        logger.info("Login failed for %s (bad password)", email)
        raise _invalid_credentials()

    logger.info("Login OK for %s (id=%s)", email, user.id)
    await record_audit(actor_id=user.id, action="login", entity_type="user", entity_id=user.id)
    return await _issue_tokens(user)


async def accept_invite(payload: AcceptInviteRequest) -> TokenResponse:
    user = await User.get_or_none(invite_token=payload.token)
    if user is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid invitation token")
    if user.invite_expires_at and user.invite_expires_at < datetime.now(timezone.utc):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invitation has expired")

    user.first_name = payload.first_name.strip()
    user.last_name = payload.last_name.strip()
    user.hashed_password = hash_password(payload.password)
    user.is_active = True
    user.invite_token = None
    user.invite_expires_at = None
    await user.save()

    await record_audit(
        actor_id=user.id, action="accept_invite", entity_type="user",
        entity_id=user.id,
        after={"is_active": True, "first_name": user.first_name, "last_name": user.last_name},
    )
    logger.info("Invite accepted for %s (id=%s)", user.email, user.id)
    return await _issue_tokens(user)


async def change_password(user: User, payload: ChangePasswordRequest) -> TokenResponse:
    """Verify the current password, set a new one, and re-issue the session.

    For security, every existing refresh token is revoked (signs out other
    devices); a fresh pair is minted so the caller's current session survives.
    The audit row never contains password material.
    """
    if not user.hashed_password or not verify_password(payload.current_password, user.hashed_password):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Current password is incorrect")
    if verify_password(payload.new_password, user.hashed_password):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "New password must be different from the current one")

    user.hashed_password = hash_password(payload.new_password)
    await user.save(update_fields=["hashed_password", "updated_at"])
    # Kill all sessions (including this one's refresh token) before issuing fresh.
    await RefreshToken.filter(user_id=user.id, revoked=False).update(revoked=True)
    await record_audit(
        actor_id=user.id, action="change_password", entity_type="user", entity_id=user.id,
    )
    logger.info("Password changed for %s (id=%s); sessions revoked", user.email, user.id)
    return await _issue_tokens(user)


async def forgot_password(payload: ForgotPasswordRequest) -> None:
    """Start a password reset: if an active account has this email, mint a
    short-lived reset token and email the link. Returns None either way — the
    caller responds identically whether or not the email exists, so this endpoint
    is not an account-enumeration oracle."""
    user = await User.get_or_none(email__iexact=payload.email)
    if user is None or not user.is_active:
        logger.info("Password reset requested for %s (no active account) — no-op", payload.email)
        return

    user.reset_token = generate_reset_token()
    user.reset_expires_at = reset_expiry()
    await user.save(update_fields=["reset_token", "reset_expires_at", "updated_at"])
    await record_audit(
        actor_id=user.id, action="request_password_reset",
        entity_type="user", entity_id=user.id,
    )

    link = f"{settings.frontend_origin.rstrip('/')}/reset-password?token={user.reset_token}"
    if email_service.is_configured():
        try:
            await email_service.send_password_reset_email(user.email, link)
        except Exception as exc:  # noqa: BLE001 — never surface delivery detail to the caller
            logger.warning("Password-reset email to %s failed: %s", user.email, exc)
    else:
        # No mailer configured (dev): log the link so it's still testable.
        logger.warning("Email not configured — password-reset link for %s: %s", user.email, link)
    logger.info("Password reset issued for %s (id=%s)", user.email, user.id)


async def reset_password(payload: ResetPasswordRequest) -> TokenResponse:
    """Complete a password reset from an emailed token: set the new password,
    consume the token, revoke every existing session, and sign this device in."""
    user = await User.get_or_none(reset_token=payload.token)
    if user is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid or expired reset link")
    if user.reset_expires_at is None or user.reset_expires_at < datetime.now(timezone.utc):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This reset link has expired")

    user.hashed_password = hash_password(payload.new_password)
    user.reset_token = None
    user.reset_expires_at = None
    user.is_active = True  # a valid reset also (re)activates the account
    await user.save(update_fields=[
        "hashed_password", "reset_token", "reset_expires_at", "is_active", "updated_at",
    ])
    # Password changed out-of-band — kill all existing sessions, then sign in here.
    await RefreshToken.filter(user_id=user.id, revoked=False).update(revoked=True)
    await record_audit(
        actor_id=user.id, action="reset_password", entity_type="user", entity_id=user.id,
    )
    logger.info("Password reset completed for %s (id=%s); sessions revoked", user.email, user.id)
    return await _issue_tokens(user)


async def refresh(payload: RefreshRequest) -> TokenResponse:
    """Validate a refresh token, rotate it, and issue a fresh token pair."""
    token = payload.refresh_token
    try:
        claims = decode_token(token)
    except jwt.PyJWTError:
        raise _invalid_token()
    if claims.get("type") != REFRESH:
        raise _invalid_token()

    record = await RefreshToken.get_or_none(jti=claims.get("jti"))
    if record is None or record.revoked:
        # Unknown or already-used jti — treat as reuse; nuke the user's sessions.
        if record is not None:
            await RefreshToken.filter(user_id=record.user_id, revoked=False).update(revoked=True)
            logger.warning("Refresh reuse detected for user=%s — all sessions revoked", record.user_id)
        raise _invalid_token()

    user = await User.get_or_none(id=int(claims["sub"]))
    if user is None or not user.is_active:
        raise _invalid_token()

    record.revoked = True  # rotate
    await record.save()
    logger.info("Refresh rotated for user=%s", user.id)
    return await _issue_tokens(user)


async def logout(payload: RefreshRequest) -> None:
    """Revoke the presented refresh token (idempotent)."""
    try:
        claims = decode_token(payload.refresh_token)
    except jwt.PyJWTError:
        return
    await RefreshToken.filter(jti=claims.get("jti")).update(revoked=True)
    logger.info("Logout — refresh token revoked (jti=%s)", claims.get("jti"))


def _invalid_credentials() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Incorrect email or password",
        headers={"WWW-Authenticate": "Bearer"},
    )


def _invalid_token() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired refresh token",
        headers={"WWW-Authenticate": "Bearer"},
    )
