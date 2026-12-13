"""JWT access/refresh token creation + decoding (HS256).

Access tokens are short-lived and carry the user's role. Refresh tokens are
long-lived, carry a unique `jti` (tracked server-side for revocation/rotation),
and are the only tokens accepted at the refresh endpoint.
"""
import secrets
from datetime import datetime, timedelta, timezone

import jwt

from app.core.config import settings

ACCESS = "access"
REFRESH = "refresh"
WS_TICKET = "ws_ticket"

# Issuer/audience bind a token to this app, so a JWT minted for/by something else
# (or missing these claims entirely) is rejected.
ISSUER = "living-high-ops"
AUDIENCE = "living-high-ops"

# WebSocket handshakes can't send an Authorization header, so we pass a ticket in
# the query string instead. Keep it very short-lived: it may land in access logs,
# and unlike the access token it's single-purpose (only opens a WS).
WS_TICKET_EXPIRE_SECONDS = 30


def create_access_token(subject: int | str, role: str, expires_minutes: int | None = None) -> str:
    minutes = expires_minutes or settings.access_token_expire_minutes
    expire = datetime.now(timezone.utc) + timedelta(minutes=minutes)
    payload = {
        "sub": str(subject), "role": role, "type": ACCESS, "exp": expire,
        "iss": ISSUER, "aud": AUDIENCE,
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def create_refresh_token(subject: int | str, jti: str, expires_days: int | None = None) -> str:
    days = expires_days or settings.refresh_token_expire_days
    expire = datetime.now(timezone.utc) + timedelta(days=days)
    payload = {
        "sub": str(subject), "jti": jti, "type": REFRESH, "exp": expire,
        "iss": ISSUER, "aud": AUDIENCE,
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def create_ws_ticket(subject: int | str) -> str:
    """Mint a short-lived, single-purpose ticket for a WebSocket handshake."""
    expire = datetime.now(timezone.utc) + timedelta(seconds=WS_TICKET_EXPIRE_SECONDS)
    payload = {
        "sub": str(subject), "type": WS_TICKET, "exp": expire,
        "iss": ISSUER, "aud": AUDIENCE,
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_token(token: str) -> dict:
    """Decode + verify a JWT. Raises jwt.PyJWTError on any problem (bad signature,
    expiry, or missing/foreign issuer/audience)."""
    return jwt.decode(
        token,
        settings.jwt_secret,
        algorithms=[settings.jwt_algorithm],
        audience=AUDIENCE,
        issuer=ISSUER,
        options={"require": ["exp", "iss", "aud", "sub"]},
    )


def new_jti() -> str:
    """Unguessable identifier for a refresh token (stored server-side)."""
    return secrets.token_urlsafe(24)


def refresh_expiry() -> datetime:
    return datetime.now(timezone.utc) + timedelta(days=settings.refresh_token_expire_days)
