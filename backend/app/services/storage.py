"""Media object storage — Cloudinary (preferred) or S3-compatible (DO/S3/R2/Supabase).

One interface, `upload_bytes(...) -> public_url`, regardless of provider.

Private-bucket mode (Supabase)
-------------------------------
When MEDIA_BASE_URL is set, uploads to S3 return a proxy URL:
  {media_base_url}/api/v1/media/file?src=<key>
All file access goes through our own API — no direct Supabase URL is ever
exposed in Page.content or to the browser. The proxy fetches objects via S3
credentials using `fetch_s3_object`.

Images uploaded to S3 are compressed to WebP before storage (Cloudinary
handles its own compression at delivery, so we skip it there).
"""
import asyncio
import io
import os
import re
from urllib.parse import parse_qs, unquote, urlencode, urlparse

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)


def _cloudinary_configured() -> bool:
    return bool(
        settings.cloudinary_cloud_name
        and settings.cloudinary_api_key
        and settings.cloudinary_api_secret
    )


def _s3_configured() -> bool:
    return bool(
        settings.spaces_endpoint
        and settings.spaces_bucket
        and settings.spaces_access_key
        and settings.spaces_secret_key
    )


def is_configured() -> bool:
    return _cloudinary_configured() or _s3_configured()


def is_s3_deletable() -> bool:
    """True when S3 storage is active and DELETE operations are possible."""
    return _s3_configured()


# Image types that benefit from WebP re-encoding before S3 upload.
# GIF (animation) and WebP (already compressed) are excluded intentionally.
_COMPRESSIBLE_IMAGE_TYPES = frozenset({"image/jpeg", "image/png", "image/bmp"})

# Documents must be delivered as raw files (Cloudinary blocks PDF delivery on
# image/upload resources by default).
_DOC_TYPES = frozenset({
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
})


# ── Compression ───────────────────────────────────────────────────────────────

def compress_image(data: bytes, content_type: str) -> tuple[bytes, str]:
    """Convert image bytes to WebP at quality 85.

    Transparent images (RGBA / PNG-with-alpha) use lossless WebP to preserve
    the alpha channel exactly. method=6 is Pillow's slowest encoder but
    produces the smallest output. Raises on failure so callers can fall through.
    """
    from PIL import Image

    img = Image.open(io.BytesIO(data))
    out = io.BytesIO()

    if img.mode in ("RGBA", "LA"):
        img.save(out, format="webp", lossless=True, method=6)
    elif img.mode == "P":
        img = img.convert("RGBA")
        img.save(out, format="webp", lossless=True, method=6)
    else:
        img = img.convert("RGB")
        img.save(out, format="webp", quality=85, method=6)

    return out.getvalue(), "image/webp"


# ── S3 client ─────────────────────────────────────────────────────────────────

def _make_s3_client():
    import boto3

    return boto3.client(
        "s3",
        endpoint_url=settings.spaces_endpoint,
        region_name=settings.spaces_region or "us-east-1",
        aws_access_key_id=settings.spaces_access_key,
        aws_secret_access_key=settings.spaces_secret_key,
    )


# ── URL helpers ───────────────────────────────────────────────────────────────

def _proxy_prefix() -> str | None:
    """The proxy URL prefix when media_base_url is configured, else None."""
    base = settings.media_base_url.rstrip("/")
    if base:
        return f"{base}{settings.api_v1_prefix}/media/file"
    return None


def _s3_direct_prefix() -> str:
    """The direct S3 public URL prefix (used only in public-bucket mode)."""
    return (
        settings.spaces_public_base.rstrip("/")
        or f"{settings.spaces_endpoint.rstrip('/')}/{settings.spaces_bucket}"
    )


def _build_url(key: str) -> str:
    """Return the canonical URL for an S3 object key.

    Proxy URL  (`<api-host>/…?src=key`)  when media_base_url is set.
    Direct S3 URL otherwise (public bucket mode).
    """
    prefix = _proxy_prefix()
    if prefix:
        return f"{prefix}?{urlencode({'src': key})}"
    return f"{_s3_direct_prefix()}/{key}"


def is_our_storage_url(url: str) -> bool:
    """True if `url` is a proxy URL or direct S3 URL pointing at our bucket."""
    if not _s3_configured():
        return False
    prefix = _proxy_prefix()
    if prefix and url.startswith(prefix):
        return True
    direct = _s3_direct_prefix()
    return bool(direct) and url.startswith(direct + "/")


def extract_key_from_url(url: str) -> str | None:
    """Extract the S3 object key from a proxy or direct S3 URL. None if not ours."""
    if not _s3_configured():
        return None
    # Proxy URL: key is in the `src` query param
    prefix = _proxy_prefix()
    if prefix and url.startswith(prefix):
        src_list = parse_qs(urlparse(url).query).get("src", [])
        return src_list[0] if src_list else None
    # Direct S3 URL
    direct_prefix = _s3_direct_prefix() + "/"
    if url.startswith(direct_prefix):
        return url[len(direct_prefix):]
    return None


# ── Fetch (proxy use) ─────────────────────────────────────────────────────────

def open_s3_object(key: str) -> dict:
    """Open an S3 object for streaming without loading it into RAM.

    Returns {"body": StreamingBody, "content_type": str}. The caller reads
    body in chunks via body.read(n). Used by the streaming media proxy.
    """
    obj = _make_s3_client().get_object(Bucket=settings.spaces_bucket, Key=key)
    return {
        "body": obj["Body"],
        "content_type": obj.get("ContentType", "application/octet-stream"),
    }


def fetch_s3_object(key: str) -> tuple[bytes, str]:
    """Fetch an S3 object fully into memory. Returns (bytes, content_type).

    Kept for callers that need the full bytes (e.g. migration scripts).
    The media proxy uses open_s3_object instead.
    """
    obj = _make_s3_client().get_object(Bucket=settings.spaces_bucket, Key=key)
    body: bytes = obj["Body"].read()
    content_type: str = obj.get("ContentType", "application/octet-stream")
    return body, content_type


# ── Copy / move ───────────────────────────────────────────────────────────────

def move_object(src_key: str, dst_key: str) -> str:
    """Server-side copy src_key → dst_key, then delete the source.

    Returns the canonical URL of the destination object.
    """
    s3 = _make_s3_client()
    s3.copy_object(
        Bucket=settings.spaces_bucket,
        CopySource={"Bucket": settings.spaces_bucket, "Key": src_key},
        Key=dst_key,
    )
    s3.delete_object(Bucket=settings.spaces_bucket, Key=src_key)
    url = _build_url(dst_key)
    logger.info("Moved S3 object %s -> %s", src_key, dst_key)
    return url


# ── Deletion ──────────────────────────────────────────────────────────────────

def delete_object(url: str) -> bool:
    """Delete an S3 object given its proxy or direct URL. Returns True if deleted."""
    if not _s3_configured():
        return False
    key = extract_key_from_url(url)
    if not key:
        logger.debug("delete_object: URL not ours, skipping: %s", url)
        return False
    try:
        _make_s3_client().delete_object(Bucket=settings.spaces_bucket, Key=key)
        logger.info("Deleted S3 object: %s", key)
        return True
    except Exception as exc:  # noqa: BLE001
        logger.warning("S3 delete failed for key=%s: %s", key, exc)
        return False


async def delete_object_async(url: str) -> bool:
    """Async wrapper around delete_object for use in async controllers."""
    return await asyncio.to_thread(delete_object, url)


# ── Upload ────────────────────────────────────────────────────────────────────

def upload_bytes(data: bytes, key: str, content_type: str | None = None) -> str:
    """Upload bytes and return the canonical URL for the object.

    Route: Cloudinary (when configured) → S3/Supabase → error.
    S3 path: compresses JPEG/PNG/BMP to WebP before upload; returns a proxy
    URL when media_base_url is set, or a direct S3 URL otherwise.
    """
    if _cloudinary_configured():
        return _upload_cloudinary(data, key, content_type)
    if _s3_configured():
        if content_type in _COMPRESSIBLE_IMAGE_TYPES:
            try:
                compressed, content_type = compress_image(data, content_type)
                size_before, size_after = len(data), len(compressed)
                base, _ = os.path.splitext(key)
                key = base + ".webp"
                data = compressed
                logger.info(
                    "WebP: %d B -> %d B (%.0f%% saving) %s",
                    size_before, size_after,
                    100 * (1 - size_after / size_before),
                    key,
                )
            except Exception as exc:  # noqa: BLE001
                logger.warning("WebP compression failed for %s, using original: %s", key, exc)
        return _upload_s3(data, key, content_type)
    raise RuntimeError("Object storage is not configured")


def _upload_cloudinary(data: bytes, key: str, content_type: str | None = None) -> str:
    import cloudinary
    import cloudinary.uploader

    cloudinary.config(
        cloud_name=settings.cloudinary_cloud_name,
        api_key=settings.cloudinary_api_key,
        api_secret=settings.cloudinary_api_secret,
        secure=True,
    )
    is_doc = content_type in _DOC_TYPES or key.lower().endswith((".pdf", ".doc", ".docx"))
    if is_doc:
        resource_type, public_id = "raw", key
    else:
        resource_type, public_id = "auto", os.path.splitext(key)[0]
    result = cloudinary.uploader.upload(
        io.BytesIO(data), public_id=public_id, resource_type=resource_type, overwrite=True
    )
    url = result["secure_url"]
    logger.info("Uploaded %s to Cloudinary as %s (%d bytes)", public_id, resource_type, len(data))
    return url


_CLOUDINARY_RE = re.compile(
    r"https?://res\.cloudinary\.com/([^/]+)/(image|raw|video)/upload/(?:v\d+/)?(.+)$"
)


def cloudinary_download_candidates(delivery_url: str) -> list[str]:
    """Authenticated URLs to fetch a Cloudinary asset whose *public* delivery is
    restricted (PDFs/ZIP/raw are blocked by default). Returns several strategies
    in priority order. Empty if not our Cloudinary asset."""
    if not _cloudinary_configured():
        return []
    m = _CLOUDINARY_RE.match(delivery_url)
    if not m:
        return []
    cloud, rtype, pid_ext = m.groups()
    if cloud != settings.cloudinary_cloud_name:
        logger.warning(
            "Cloudinary asset cloud '%s' != configured '%s' — cannot sign a download for %s",
            cloud, settings.cloudinary_cloud_name, delivery_url,
        )
        return []
    try:
        import cloudinary
        import cloudinary.utils

        cloudinary.config(
            cloud_name=settings.cloudinary_cloud_name,
            api_key=settings.cloudinary_api_key,
            api_secret=settings.cloudinary_api_secret,
            secure=True,
        )
        pid_ext = unquote(pid_ext)
        if rtype == "raw":
            pid, fmt = pid_ext, ""
        else:
            pid, _, fmt = pid_ext.rpartition(".")
            pid = pid or pid_ext

        out: list[str] = []
        for typ in ("upload", "authenticated", "private"):
            try:
                out.append(cloudinary.utils.private_download_url(pid, fmt, resource_type=rtype, type=typ))
            except Exception:  # noqa: BLE001
                pass
        try:
            url, _ = cloudinary.utils.cloudinary_url(
                pid_ext if rtype == "raw" else pid, resource_type=rtype,
                type="upload", sign_url=True, secure=True,
            )
            out.append(url)
        except Exception:  # noqa: BLE001
            pass
        return out
    except Exception as exc:  # noqa: BLE001
        logger.warning("Cloudinary signed download build failed for %s: %s", delivery_url, exc)
        return []


def cloudinary_signed_download(delivery_url: str) -> str | None:
    cands = cloudinary_download_candidates(delivery_url)
    return cands[0] if cands else None


def _upload_s3(data: bytes, key: str, content_type: str | None) -> str:
    extra: dict = {}
    if content_type:
        extra["ContentType"] = content_type
    if settings.spaces_public_acl:
        extra["ACL"] = "public-read"
    _make_s3_client().put_object(Bucket=settings.spaces_bucket, Key=key, Body=data, **extra)
    url = _build_url(key)
    logger.info("Uploaded %s to S3 (%d bytes) -> %s", key, len(data), url)
    return url
