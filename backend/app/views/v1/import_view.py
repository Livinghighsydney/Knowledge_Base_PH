"""Import view — one-time Google Docs import endpoints.

RBAC mirrors page authoring: any active user can import building/department
pages; general pages are admin-only. WordPress type is rejected by PageCreate.
"""
from urllib.parse import quote

from fastapi import APIRouter, Depends, Header, HTTPException, status
from fastapi.responses import RedirectResponse

from app.controllers import import_controller
from app.core.config import settings
from app.core.logging import get_logger
from app.dependencies.auth import get_current_user
from app.models.enums import ADMIN_ROLES, PageType
from app.models.page import Page
from app.models.user import User
from app.schemas.google_import import AuthUrlOut, GoogleDoc, ImportCommit, PreviewOut, PreviewRequest
from app.schemas.page import PageOut

logger = get_logger(__name__)
router = APIRouter(tags=["import"])


def _guard(user: User, page_type: PageType) -> None:
    if page_type == PageType.GENERAL and user.role not in ADMIN_ROLES:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only admins can import general pages")


@router.get("/google/auth-url", response_model=AuthUrlOut)
async def google_auth_url(user: User = Depends(get_current_user)) -> AuthUrlOut:
    return AuthUrlOut(url=import_controller.auth_url())


@router.get("/google/callback")
async def google_callback(code: str | None = None, error: str | None = None) -> RedirectResponse:
    """OAuth redirect target — exchange the code, then bounce the popup to a
    same-origin frontend handler that relays the token (avoids opener/COOP)."""
    token = ""
    if code and not error:
        try:
            from app.services import google_import
            token = await google_import.exchange_code(code)
        except Exception as exc:  # noqa: BLE001
            logger.warning("Google token exchange failed: %s", exc)
    dest = f"{settings.frontend_origin}/google-auth.html#access_token={quote(token)}"
    return RedirectResponse(dest)


@router.get("/google/documents", response_model=list[GoogleDoc])
async def google_documents(
    x_google_token: str = Header(..., description="Google OAuth access token"),
    user: User = Depends(get_current_user),
) -> list[dict]:
    # Token comes via header (not query string) to keep it out of access logs.
    return await import_controller.list_docs(x_google_token)


@router.post("/google/preview", response_model=PreviewOut)
async def google_preview(payload: PreviewRequest, user: User = Depends(get_current_user)) -> PreviewOut:
    return await import_controller.preview(payload.access_token, payload.file_id)


@router.post("/google/commit", response_model=PageOut, status_code=status.HTTP_201_CREATED)
async def google_commit(payload: ImportCommit, user: User = Depends(get_current_user)) -> Page:
    _guard(user, payload.type)
    return await import_controller.commit(user, payload)
