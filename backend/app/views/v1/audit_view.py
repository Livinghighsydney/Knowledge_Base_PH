"""Audit view — filtered read API (GM/Admin) + live WebSocket feed.

The audit trail is visible to managers (GM, Admin, Super Admin). Staff are
denied. The WebSocket can't send an Authorization header, so the client first
POSTs to `/audit/stream-ticket` (authenticated normally) to get a short-lived
single-purpose ticket, then opens `/audit/stream?ticket=...`. This keeps the
long-lived access token out of URLs and access logs.
"""
from datetime import datetime

import jwt
from fastapi import APIRouter, Depends, Query, WebSocket, WebSocketDisconnect

from app.controllers import audit_controller
from app.core.logging import get_logger
from app.core.security.tokens import WS_TICKET, create_ws_ticket, decode_token
from app.core.ws import AUDIT_CHANNEL, hub
from app.dependencies.auth import require_manager
from app.models.enums import MANAGER_ROLES
from app.models.user import User
from app.schemas.audit import AuditPage

logger = get_logger(__name__)
router = APIRouter(tags=["audit"])


@router.post("/stream-ticket")
async def stream_ticket(manager: User = Depends(require_manager)) -> dict:
    """Mint a short-lived ticket the client uses to open the audit WebSocket."""
    return {"ticket": create_ws_ticket(manager.id)}


@router.get("", response_model=AuditPage)
async def list_audit(
    actor_id: int | None = Query(None),
    action: str | None = Query(None),
    entity_type: str | None = Query(None),
    search: str | None = Query(None),
    date_from: datetime | None = Query(None),
    date_to: datetime | None = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    _manager: User = Depends(require_manager),
) -> AuditPage:
    """List audit entries, newest first, with optional filters + pagination."""
    return await audit_controller.list_audit(
        actor_id=actor_id,
        action=action,
        entity_type=entity_type,
        search=search,
        date_from=date_from,
        date_to=date_to,
        limit=limit,
        offset=offset,
    )


@router.websocket("/stream")
async def audit_stream(websocket: WebSocket, ticket: str = Query(...)) -> None:
    """Live feed of new audit entries. Managers only, authed via a short-lived
    ?ticket= minted at POST /audit/stream-ticket."""
    user = await _authenticate_ws(ticket)
    if user is None:
        await websocket.close(code=4401)  # unauthorized
        return

    await hub.connect(AUDIT_CHANNEL, websocket)
    try:
        # We don't expect inbound messages; loop keeps the socket open and lets
        # us notice disconnects. Any received frame is ignored.
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        await hub.disconnect(AUDIT_CHANNEL, websocket)


async def _authenticate_ws(ticket: str) -> User | None:
    try:
        claims = decode_token(ticket)
    except jwt.PyJWTError:
        return None
    if claims.get("type") != WS_TICKET:
        return None
    sub = claims.get("sub")
    if sub is None:
        return None
    user = await User.get_or_none(id=int(sub))
    if user is None or not user.is_active or user.role not in MANAGER_ROLES:
        return None
    return user
