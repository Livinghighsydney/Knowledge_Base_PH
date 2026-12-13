"""Google Docs one-time import — OAuth + Drive export + HTML sanitize.

Talks to Google's REST endpoints directly via httpx (no heavy client lib).
Read-only Drive scope; the app is an "External"/Testing OAuth client, so a
small set of staff are added as test users. Nothing here writes back to Google.
"""
import re
from urllib.parse import urlencode

import bleach
import httpx

from app.core.config import settings

# Google's HTML export wraps content in <head><style>…</style></head><body>…;
# bleach keeps the *text* of stripped tags, so drop these blocks (content and
# all) before sanitizing, or a wall of CSS leaks into the page.
_DROP_BLOCKS = re.compile(r"<(head|script|style)\b[^>]*>.*?</\1>", re.IGNORECASE | re.DOTALL)

AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token"
DRIVE_FILES = "https://www.googleapis.com/drive/v3/files"
DOC_MIME = "application/vnd.google-apps.document"


class GoogleApiError(Exception):
    """A Google API call failed; carries Google's own error message."""


def _check(resp: httpx.Response) -> httpx.Response:
    if resp.is_success:
        return resp
    try:
        detail = resp.json().get("error", {}).get("message", resp.text)
    except Exception:  # noqa: BLE001
        detail = resp.text
    raise GoogleApiError(f"{resp.status_code}: {detail}")

# Formatting we keep — matches what the Tiptap editor can render.
ALLOWED_TAGS = [
    "p", "br", "h1", "h2", "h3", "strong", "b", "em", "i", "u", "s",
    "ul", "ol", "li", "blockquote", "a", "table", "thead", "tbody",
    "tr", "td", "th", "hr",
]
ALLOWED_ATTRS = {"a": ["href", "title"]}


def is_configured() -> bool:
    return bool(settings.google_client_id and settings.google_client_secret)


def build_auth_url(state: str) -> str:
    params = {
        "client_id": settings.google_client_id,
        "redirect_uri": settings.google_redirect_uri,
        "response_type": "code",
        "scope": settings.google_scope,
        "access_type": "online",
        "prompt": "consent",
        "state": state,
    }
    return f"{AUTH_ENDPOINT}?{urlencode(params)}"


async def exchange_code(code: str) -> str:
    """Swap an auth code for an access token."""
    async with httpx.AsyncClient(timeout=20) as client:
        resp = await client.post(TOKEN_ENDPOINT, data={
            "code": code,
            "client_id": settings.google_client_id,
            "client_secret": settings.google_client_secret,
            "redirect_uri": settings.google_redirect_uri,
            "grant_type": "authorization_code",
        })
    _check(resp)
    return resp.json()["access_token"]


async def list_documents(access_token: str) -> list[dict]:
    """List the user's Google Docs (most-recently-modified first)."""
    async with httpx.AsyncClient(timeout=20) as client:
        resp = await client.get(DRIVE_FILES, headers=_bearer(access_token), params={
            "q": f"mimeType='{DOC_MIME}' and trashed=false",
            "fields": "files(id,name,modifiedTime)",
            "orderBy": "modifiedTime desc",
            "pageSize": 100,
        })
    _check(resp)
    return resp.json().get("files", [])


async def fetch_document(access_token: str, file_id: str) -> dict:
    """Export a Doc as sanitized HTML; return {title, content}."""
    async with httpx.AsyncClient(timeout=30) as client:
        meta = await client.get(f"{DRIVE_FILES}/{file_id}",
                                headers=_bearer(access_token), params={"fields": "name"})
        _check(meta)
        export = await client.get(f"{DRIVE_FILES}/{file_id}/export",
                                  headers=_bearer(access_token), params={"mimeType": "text/html"})
        _check(export)
    return {"title": meta.json().get("name", "Untitled"), "content": sanitize_html(export.text)}


def sanitize_html(html: str) -> str:
    """Strip scripts/styles/attrs down to the editor-supported subset."""
    without_blocks = _DROP_BLOCKS.sub("", html)
    cleaned = bleach.clean(without_blocks, tags=ALLOWED_TAGS, attributes=ALLOWED_ATTRS, strip=True)
    return cleaned.strip()


def _bearer(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}
