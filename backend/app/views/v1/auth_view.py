"""Auth view — login, invite acceptance, token refresh, logout."""
from fastapi import APIRouter, Depends, status
from fastapi.security import OAuth2PasswordRequestForm

from app.controllers import auth_controller
from app.core.logging import get_logger
from app.core.ratelimit import RateLimiter
from app.dependencies.auth import get_current_user
from app.models.user import User
from app.schemas.auth import (
    AcceptInviteRequest, ChangePasswordRequest, ForgotPasswordRequest,
    RefreshRequest, ResetPasswordRequest, TokenResponse,
)
from app.schemas.user import UserOut

logger = get_logger(__name__)
router = APIRouter(tags=["auth"])

# Per-IP throttles on the unauthenticated / credential-verifying endpoints.
# Tight on login (password guessing), a little looser on token operations.
_login_limit = RateLimiter(times=10, seconds=60, bucket="login")
_invite_limit = RateLimiter(times=10, seconds=60, bucket="accept_invite")
_refresh_limit = RateLimiter(times=30, seconds=60, bucket="refresh")
_password_limit = RateLimiter(times=5, seconds=60, bucket="change_password")
# Forgot/reset: tight, to blunt email-spamming and token brute-forcing.
_forgot_limit = RateLimiter(times=5, seconds=60, bucket="forgot_password")
_reset_limit = RateLimiter(times=10, seconds=60, bucket="reset_password")


@router.get("/me", response_model=UserOut)
async def me(user: User = Depends(get_current_user)) -> User:
    """Return the currently authenticated user."""
    return user


@router.post("/login", response_model=TokenResponse, dependencies=[Depends(_login_limit)])
async def login(form: OAuth2PasswordRequestForm = Depends()) -> TokenResponse:
    """OAuth2 password login. `username` field carries the email."""
    logger.debug("POST /auth/login for %s", form.username)
    return await auth_controller.login(email=form.username, password=form.password)


@router.post("/accept-invite", response_model=TokenResponse, dependencies=[Depends(_invite_limit)])
async def accept_invite(payload: AcceptInviteRequest) -> TokenResponse:
    """Set a password for an invited account and activate it."""
    logger.debug("POST /auth/accept-invite")
    return await auth_controller.accept_invite(payload)


@router.post("/forgot-password", status_code=status.HTTP_202_ACCEPTED,
             dependencies=[Depends(_forgot_limit)])
async def forgot_password(payload: ForgotPasswordRequest) -> dict:
    """Email a password-reset link if the address maps to an active account.
    Always returns the same response (no account enumeration)."""
    logger.debug("POST /auth/forgot-password")
    await auth_controller.forgot_password(payload)
    return {"detail": "If an account exists for that email, a reset link is on its way."}


@router.post("/reset-password", response_model=TokenResponse, dependencies=[Depends(_reset_limit)])
async def reset_password(payload: ResetPasswordRequest) -> TokenResponse:
    """Set a new password from an emailed reset token; returns a fresh session."""
    logger.debug("POST /auth/reset-password")
    return await auth_controller.reset_password(payload)


@router.post("/change-password", response_model=TokenResponse, dependencies=[Depends(_password_limit)])
async def change_password(
    payload: ChangePasswordRequest, user: User = Depends(get_current_user)
) -> TokenResponse:
    """Change the current user's password; returns a fresh token pair."""
    logger.debug("POST /auth/change-password by user=%s", user.id)
    return await auth_controller.change_password(user, payload)


@router.post("/refresh", response_model=TokenResponse, dependencies=[Depends(_refresh_limit)])
async def refresh(payload: RefreshRequest) -> TokenResponse:
    """Exchange a valid refresh token for a new (rotated) token pair."""
    logger.debug("POST /auth/refresh")
    return await auth_controller.refresh(payload)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(payload: RefreshRequest) -> None:
    """Revoke the presented refresh token."""
    logger.debug("POST /auth/logout")
    await auth_controller.logout(payload)
