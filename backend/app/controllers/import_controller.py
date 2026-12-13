"""Import controller — orchestrates the one-time Google Docs → Page migration."""
import secrets

from fastapi import HTTPException, status
from pydantic import ValidationError

from app.controllers import page_controller
from app.core.logging import get_logger
from app.models.enums import PageSource
from app.models.page import Page
from app.models.user import User
from app.schemas.google_import import ImportCommit, PreviewOut
from app.schemas.page import PageCreate
from app.services import google_import

logger = get_logger(__name__)


def _require_configured() -> None:
    if not google_import.is_configured():
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Google import is not configured on this server",
        )


def _google_error(exc: google_import.GoogleApiError) -> HTTPException:
    msg = str(exc)
    logger.warning("Google API error: %s", msg)
    hint = ""
    if "drive" in msg.lower() and ("disabled" in msg.lower() or "has not been used" in msg.lower()):
        hint = " — enable the Google Drive API in your Cloud project, then retry."
    return HTTPException(status.HTTP_502_BAD_GATEWAY, f"Google error: {msg}{hint}")


def auth_url() -> str:
    _require_configured()
    return google_import.build_auth_url(state=secrets.token_urlsafe(16))


async def list_docs(access_token: str) -> list[dict]:
    _require_configured()
    try:
        return await google_import.list_documents(access_token)
    except google_import.GoogleApiError as exc:
        raise _google_error(exc)


async def preview(access_token: str, file_id: str) -> PreviewOut:
    _require_configured()
    try:
        doc = await google_import.fetch_document(access_token, file_id)
    except google_import.GoogleApiError as exc:
        raise _google_error(exc)
    already = await Page.exists(source=PageSource.GOOGLE_IMPORT, source_ref=file_id)
    return PreviewOut(title=doc["title"], content=doc["content"], already_imported=already)


async def commit(user: User, payload: ImportCommit) -> Page:
    _require_configured()
    if await Page.exists(source=PageSource.GOOGLE_IMPORT, source_ref=payload.file_id):
        raise HTTPException(status.HTTP_409_CONFLICT, "This document has already been imported")

    try:
        doc = await google_import.fetch_document(payload.access_token, payload.file_id)
    except google_import.GoogleApiError as exc:
        raise _google_error(exc)
    try:
        page_in = PageCreate(
            type=payload.type,
            title=payload.title or doc["title"],
            content=doc["content"],
            address=payload.address,
            suburb=payload.suburb,
            bedrooms=payload.bedrooms,
            bathrooms=payload.bathrooms,
            department=payload.department,
        )
    except ValidationError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, exc.errors()[0]["msg"])
    page = await page_controller.create_page(
        user, page_in, source=PageSource.GOOGLE_IMPORT, source_ref=payload.file_id
    )
    logger.info("Imported Google doc %s -> page %s by user=%s", payload.file_id, page.id, user.id)
    return page
