"""Media view — authenticated file upload for the rich-text editor.

Uploads go to object storage (Cloudinary/S3) via the shared storage service and
return a public URL the editor embeds. This isn't tied to a Page entity, so it
writes no AuditLog row — the Page save that references the media is what's
audited.

Private-bucket proxy
--------------------
When MEDIA_BASE_URL is set, upload_bytes returns a proxy URL of the form:
  {media_base_url}/api/v1/media/file?src=<s3-key>
`serve_file` detects `src` values that are S3 keys (no http:// prefix) and
fetches the object directly from S3 using credentials — the Supabase URL is
never exposed to the browser.
"""
import asyncio
import re
import uuid
from urllib.parse import urlparse

import httpx
from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile, status
from fastapi.responses import StreamingResponse

from app.core.config import settings
from app.core.logging import get_logger
from app.core.uploads import MIME_EXT, validate_upload
from app.dependencies.auth import get_current_user
from app.models.user import User
from app.services import storage

logger = get_logger(__name__)
router = APIRouter(tags=["media"])

# Content types by extension for the document proxy (so the browser opens inline).
_DOC_CTYPE = {
    ".pdf": "application/pdf",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".xls": "application/vnd.ms-excel",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".ppt": "application/vnd.ms-powerpoint",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ".rtf": "application/rtf",
    ".csv": "text/csv",
}


# S3 key safety pattern — must be a relative path, no traversal, no absolute paths.
# Matches keys like "editor/abc123.webp" or "migrated/def456.pdf".
_S3_KEY_RE = re.compile(r'^[a-zA-Z0-9][a-zA-Z0-9/_.\-]*$')


def _is_safe_s3_key(src: str) -> bool:
    return bool(_S3_KEY_RE.match(src)) and ".." not in src


# Uploads are stored under a fresh random name (`<uuid4 hex>.<ext>`), so the bytes
# behind such a key never change: browsers may cache them for a year without
# revalidating, which saves repeat downloads (and storage egress). Anything not
# named that way keeps a short cache.
_IMMUTABLE_NAME_RE = re.compile(r"(?:^|/)[0-9a-f]{32}\.[a-z0-9]{1,5}$")
_CACHE_IMMUTABLE = "private, max-age=31536000, immutable"
_CACHE_SHORT = "private, max-age=600"


def _cache_control(src: str) -> str:
    path = src.split("?", 1)[0].lower()
    return _CACHE_IMMUTABLE if _IMMUTABLE_NAME_RE.search(path) else _CACHE_SHORT


def _allowed_source(url: str) -> bool:
    """Only proxy files from our own object storage (SSRF guard)."""
    try:
        p = urlparse(url)
    except ValueError:
        return False
    if p.scheme not in ("http", "https"):
        return False
    host = (p.hostname or "").lower()
    if host == "res.cloudinary.com":
        # Allow any Cloudinary delivery URL — covers legacy assets from r9wbthgh
        # (Papyrs account) that are still referenced in Page.content.
        return True
    # S3-compatible storage (Supabase, DO Spaces, R2, …)
    return storage.is_our_storage_url(url)

# Editor embeds images/short video clips and attaches office documents
# (PDF, Word, Excel, PowerPoint, RTF, CSV — legacy and OOXML variants).
_ALLOWED_PREFIXES = (
    "image/", "video/",
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/rtf",
    "text/csv",
)
_MAX_BYTES = 40 * 1024 * 1024  # 40 MB


@router.post("/upload")
async def upload_media(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
) -> dict:
    """Upload an image/video file and return its public URL for embedding."""
    if not storage.is_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Media storage is not configured on the server.",
        )

    data = await file.read()
    if len(data) > _MAX_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File is too large (max 25 MB).",
        )

    # Trust the sniffed type, not the client's Content-Type/filename.
    content_type = validate_upload(data, _ALLOWED_PREFIXES)
    # pages/staging/ until the page is saved and the asset is assigned a page_id via orphan GC
    key = f"pages/staging/{uuid.uuid4().hex}{MIME_EXT[content_type]}"
    try:
        # storage.upload_bytes is a sync SDK call — keep it off the event loop.
        url = await asyncio.to_thread(storage.upload_bytes, data, key, content_type)
    except Exception as exc:  # noqa: BLE001 — surface any storage failure as 502
        
        logger.error("Editor media upload failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY, detail="Upload to storage failed."
        )

    logger.info("Editor media uploaded by user=%s -> %s", user.id, url)
    return {"url": url, "content_type": content_type}


@router.get("/file")
async def serve_file(src: str = Query(..., description="S3 object key or storage URL")):
    """Stream a stored file inline from our own domain.

    Accepts two forms of `src`:
    - S3 object key (e.g. "migrated/abc123.webp") — fetched directly from S3
      using credentials; the Supabase URL is never sent to the browser.
    - Full storage URL (Cloudinary or S3 public URL) — proxied via httpx.

    Public (no auth) so images/docs render in new tabs; restricted to our own
    storage via key safety check and SSRF guard on the URL path.
    """
    # ── S3 key path (private-bucket mode) ─────────────────────────────────────
    if not src.startswith(("http://", "https://")):
        if not storage.is_s3_deletable():
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST,
                                detail="Storage not configured.")
        if not _is_safe_s3_key(src):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST,
                                detail="Invalid file source.")
        try:
            s3obj = await asyncio.to_thread(storage.open_s3_object, src)
        except Exception as exc:  # noqa: BLE001
            logger.warning("S3 key fetch failed for key=%s: %s", src, exc)
            raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY,
                                detail="Could not fetch the file.")
        ext = "." + src.rsplit(".", 1)[-1].lower() if "." in src else ""
        ctype = _DOC_CTYPE.get(ext) or s3obj["content_type"]
        filename = src.rsplit("/", 1)[-1] or "file"
        s3_body = s3obj["body"]

        async def _stream_chunks():
            while True:
                chunk = await asyncio.to_thread(s3_body.read, 65536)
                if not chunk:
                    break
                yield chunk

        return StreamingResponse(
            _stream_chunks(),
            media_type=ctype,
            headers={
                "Content-Disposition": f'inline; filename="{filename}"',
                "Cache-Control": _cache_control(src),
            },
        )

    # ── Full URL path (Cloudinary or public S3) ────────────────────────────────
    if not _allowed_source(src):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid file source.")

    async with httpx.AsyncClient(follow_redirects=True) as client:
        resp = await client.get(src, timeout=60)
        # Cloudinary blocks direct PDF/ZIP/raw delivery by default (401/403). Retry
        # via authenticated signed downloads — trying each strategy until one succeeds.
        if resp.status_code in (401, 403):
            tried: list[str] = []
            for cand in storage.cloudinary_download_candidates(src):
                alt = await client.get(cand, timeout=60)
                if alt.is_success:
                    resp = alt
                    break
                tried.append(str(alt.status_code))
            else:
                if tried:
                    logger.warning("Doc proxy: all signed candidates failed (%s) for %s",
                                   ", ".join(tried), src)
    if not resp.is_success:
        logger.warning("Doc proxy fetch failed (%s) for %s", resp.status_code, src)
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Could not fetch the file.")

    ext = "." + src.rsplit(".", 1)[-1].split("?")[0].lower() if "." in src.rsplit("/", 1)[-1] else ""
    ctype = _DOC_CTYPE.get(ext) or resp.headers.get("content-type") or "application/octet-stream"
    filename = src.rsplit("/", 1)[-1].split("?")[0] or "document"
    return Response(
        content=resp.content,
        media_type=ctype,
        headers={
            "Content-Disposition": f'inline; filename="{filename}"',
            "Cache-Control": _cache_control(src),
        },
    )
