"""Auth/RBAC dependencies — resolve the current user and guard by role."""
import time

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer

from app.core.config import settings
from app.core.security.tokens import ACCESS, decode_token
from app.models.enums import ADMIN_ROLES, MANAGER_ROLES, UserRole
from app.models.user import User

oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl=f"{settings.api_v1_prefix.lstrip('/')}/auth/login"
)

_CREDENTIALS_EXC = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Could not validate credentials",
    headers={"WWW-Authenticate": "Bearer"},
)

# ── User cache ────────────────────────────────────────────────────────────────
# Every authenticated request previously did a DB round-trip to Supabase just
# to load the User row. With Railway and Supabase in different regions that
# alone accounts for ~400ms per request. Cache the object in-process with a
# short TTL so the common case (same user, sequential requests) hits memory.
# Invalidated immediately on role/teams/deactivation changes so security gates
# never observe a stale value for more than the TTL in the worst case (another
# worker made the change). For a small internal team this is a safe trade-off.
_USER_CACHE_TTL = 30.0  # seconds
_user_cache: dict[int, User] = {}
_user_cache_at: dict[int, float] = {}


def invalidate_user_cache(user_id: int) -> None:
    """Drop a single user from the cache. Call after role/teams/delete changes."""
    _user_cache.pop(user_id, None)
    _user_cache_at.pop(user_id, None)


async def _get_user(user_id: int) -> User | None:
    now = time.monotonic()
    cached = _user_cache.get(user_id)
    if cached is not None and now - _user_cache_at.get(user_id, 0) < _USER_CACHE_TTL:
        return cached
    user = await User.get_or_none(id=user_id)
    if user is not None and user.is_active:
        _user_cache[user_id] = user
        _user_cache_at[user_id] = now
    return user


async def get_current_user(token: str = Depends(oauth2_scheme)) -> User:
    """Decode the bearer token and load the active user it points to."""
    try:
        payload = decode_token(token)
        user_id = payload.get("sub")
    except jwt.PyJWTError:
        raise _CREDENTIALS_EXC
    # Only access tokens may authenticate requests — refresh tokens are rejected.
    if user_id is None or payload.get("type") != ACCESS:
        raise _CREDENTIALS_EXC

    user = await _get_user(int(user_id))
    if user is None or not user.is_active:
        raise _CREDENTIALS_EXC
    return user


def require_admin(user: User = Depends(get_current_user)) -> User:
    """Allow Admin or Super Admin users through."""
    if user.role not in ADMIN_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Admin privileges required"
        )
    return user


def require_manager(user: User = Depends(get_current_user)) -> User:
    """Allow GM, Admin, or Super Admin (delete pages, run migrations, most modules)."""
    if user.role not in MANAGER_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Manager privileges required"
        )
    return user


def require_super_admin(user: User = Depends(get_current_user)) -> User:
    """Allow only Super Admin users through."""
    if user.role != UserRole.SUPER_ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Super Admin privileges required"
        )
    return user
