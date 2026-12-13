"""Orphan asset cleanup — delete unreferenced S3 objects when pages change.

Called by page_controller on content update and delete. An asset URL is
considered orphaned when no Page.content references it after the change.
Only runs when S3 storage is active (Cloudinary manages its own lifecycle).
"""
import asyncio
import re

from app.core.logging import get_logger
from app.models.page import Page
from app.services import storage

logger = get_logger(__name__)

_URL_RE = re.compile(r'https?://[^\s"\'<>)]+', re.IGNORECASE)


def extract_asset_urls(content: str | None) -> set[str]:
    """Return all our-storage asset URLs found in page HTML content."""
    if not content:
        return set()
    return {url for url in _URL_RE.findall(content) if storage.is_our_storage_url(url)}


_STAGING_PREFIX = "pages/staging/"


async def promote_staging_assets(content: str, page_id: int) -> str:
    """Move any pages/staging/ assets embedded in content to pages/{page_id}/.

    Called on every page create/update so files uploaded during editing land
    in their permanent location immediately. Returns updated content.
    """
    if not storage.is_s3_deletable() or not content:
        return content

    urls = extract_asset_urls(content)
    replacements: dict[str, str] = {}
    for url in urls:
        key = storage.extract_key_from_url(url)
        if not key or not key.startswith(_STAGING_PREFIX):
            continue
        filename = key[len(_STAGING_PREFIX):]
        dst_key = f"pages/{page_id}/{filename}"
        try:
            new_url = await asyncio.to_thread(storage.move_object, key, dst_key)
            replacements[url] = new_url
        except Exception as exc:  # noqa: BLE001
            logger.warning("Staging promote failed for %s: %s", key, exc)

    if replacements:
        for old, new in replacements.items():
            content = content.replace(old, new)
        logger.info("Promoted %d staging asset(s) to pages/%d/", len(replacements), page_id)
    return content


async def release_orphaned_assets(
    removed_urls: set[str],
    exclude_page_id: int | None = None,
) -> int:
    """Delete any URL from storage that no page references anymore.

    exclude_page_id: skip this page when counting references — pass the ID of
    the page being updated so its old (pre-save) content doesn't keep the
    asset alive. Not needed for delete (the page is already gone).
    Returns the number of objects deleted.
    """
    if not removed_urls or not storage.is_s3_deletable():
        return 0

    deleted = 0
    for url in removed_urls:
        qs = Page.filter(content__contains=url)
        if exclude_page_id is not None:
            qs = qs.exclude(id=exclude_page_id)
        if await qs.exists():
            logger.debug("Asset still referenced by another page, keeping: %s", url)
            continue
        ok = await storage.delete_object_async(url)
        if ok:
            deleted += 1

    if deleted:
        logger.info("Orphan cleanup: deleted %d asset(s)", deleted)
    return deleted
