"""Migration controller — starts/resumes/pauses the Papyrs background jobs.

Resumable by design: each migrated Page stores its Papyrs id in `source_ref`,
so a re-run skips what's already done and continues the rest. Progress lives in
the MigrationJob row, so it survives process restarts (Railway sleep etc.).
"""
import asyncio
import re
from collections import defaultdict
from datetime import datetime, timezone
from urllib.parse import urlparse

from tortoise.exceptions import IntegrityError

from app.core.logging import get_logger
from app.models.enums import (
    MigrationKind, MigrationState, PageSource, PageStatus, PageType, PageVisibility,
)
from app.models.migration_job import MigrationJob
from app.models.page import Page
from app.services.audit_service import record_audit
from app.services.embedding_service import build_embedding_text, generate_embedding
from app.services.papyrs.client import PapyrsAuthError, PapyrsClient, set_session_cookie
from app.services.papyrs.converter import _try_rehost, convert_page
from app.services.papyrs.reformat import (
    assemble, build_template, embed_remaining_links, existing_image_srcs,
    file_card, gallery_image_paths, verify_text, video_card,
)
from app.services.sanitize import sanitize_page_html

_PAUSED_STATES = (MigrationState.PAUSED, MigrationState.AWAITING_COOKIE)

logger = get_logger(__name__)

HANDBOOK_CATEGORY = "Main/Property By Property Handbooks"
REFORMAT_PROTECTED_IDS = [217, 218, 219, 220, 221]  # manual pages, never reformatted
# Strong refs to running tasks — without this the event loop can garbage-collect
# the background task mid-run (which looked like "closing the modal stops it").
_tasks: dict[str, asyncio.Task] = {}
# Per-run batch size for the reformat job (None = run to the end). In-memory: set
# on start, read by the runner. Survives the run; lost on restart (resumes by
# offset regardless).
_limits: dict[str, int | None] = {}


async def ensure_job(kind: MigrationKind) -> MigrationJob:
    job, _ = await MigrationJob.get_or_create(kind=kind)
    return job


async def pause(kind: MigrationKind) -> MigrationJob:
    job = await ensure_job(kind)
    if job.state == MigrationState.RUNNING:
        job.state = MigrationState.PAUSED
        await job.save(update_fields=["state"])
    return job


async def reset(kind: MigrationKind) -> MigrationJob:
    """Zero a job back to IDLE so it can be re-run from scratch. Stops any live
    runner and clears the batch limit + all counters/errors."""
    task = _tasks.get(kind.value)
    if task and not task.done():
        task.cancel()
        _tasks.pop(kind.value, None)
    _limits.pop(kind.value, None)
    job = await ensure_job(kind)
    job.state = MigrationState.IDLE
    job.total = job.processed = job.created = job.updated = job.skipped = job.failed = 0
    job.errors = []
    job.duplicates = []
    job.pending_media = []
    job.message = None
    job.started_at = None
    job.finished_at = None
    await job.save()
    return job


async def set_cookie(kind: MigrationKind, cookie: str) -> MigrationJob:
    """Update the Papyrs session cookie at runtime and resume if it was waiting."""
    set_session_cookie(cookie)
    job = await ensure_job(kind)
    if job.state == MigrationState.AWAITING_COOKIE:
        job.state = MigrationState.RUNNING
        job.message = None
        await job.save(update_fields=["state", "message"])
    return job


async def _wait_while_paused(kind: MigrationKind) -> None:
    while (await ensure_job(kind)).state in _PAUSED_STATES:
        await asyncio.sleep(2)


async def start(kind: MigrationKind, actor_id: int, limit: int | None = None) -> MigrationJob:
    job = await ensure_job(kind)
    _limits[kind.value] = limit  # batch size for this run (reformat); None = all
    task = _tasks.get(kind.value)
    if task and not task.done():
        if job.state != MigrationState.RUNNING:  # resume a paused, still-alive runner
            job.state = MigrationState.RUNNING
            await job.save(update_fields=["state"])
        return job
    if not PapyrsClient().is_configured():
        job.state = MigrationState.FAILED
        job.message = "Papyrs is not configured on the server"
        await job.save()
        return job

    job.state = MigrationState.RUNNING
    job.message = None
    job.finished_at = None
    if not job.started_at:
        job.started_at = datetime.now(timezone.utc)
    await job.save()
    task = asyncio.create_task(_safe_run(kind, actor_id))
    _tasks[kind.value] = task  # keep a strong ref so it isn't GC'd
    task.add_done_callback(lambda _: _tasks.pop(kind.value, None))
    return job


async def _safe_run(kind: MigrationKind, actor_id: int) -> None:
    try:
        if kind == MigrationKind.PAPYRS_HANDBOOKS:
            await _run_handbooks(actor_id)
        elif kind == MigrationKind.PAPYRS_REFORMAT:
            await _run_reformat(actor_id)
    except Exception as exc:  # noqa: BLE001
        logger.exception("Migration %s crashed", kind)
        job = await ensure_job(kind)
        job.state = MigrationState.FAILED
        job.message = str(exc)[:500]
        await job.save()


async def _run_handbooks(actor_id: int) -> None:
    kind = MigrationKind.PAPYRS_HANDBOOKS
    job = await ensure_job(kind)
    client = PapyrsClient()

    pages = await client.list_pages()
    scope = [p for p in pages if p.get("category") == HANDBOOK_CATEGORY]

    by_title: dict[str, list] = defaultdict(list)
    for p in scope:
        by_title[p.get("title")].append(p.get("id"))
    job.duplicates = [{"title": t, "page_ids": ids} for t, ids in by_title.items() if len(ids) > 1]

    # Only process pages not already migrated — resume-safe, no skip inflation.
    existing = set(await Page.filter(source=PageSource.PAPYRS).values_list("source_ref", flat=True))
    todo = [p for p in scope if p.get("id") not in existing]
    done = len(scope) - len(todo)
    job.total = len(scope)
    job.processed = done
    job.created = done
    job.skipped = 0
    job.failed = 0
    job.errors = []
    await job.save()

    for p in todo:
        await _wait_while_paused(kind)  # honor pause without killing the task
        pid, title = p.get("id"), (p.get("title") or "Untitled")

        while True:  # retry the same page across a cookie refresh
            try:
                detail = await client.get_page(pid)
                widgets = [w for col in (detail.get("json") or []) for w in col]
                has_iframe = any(w.get("classname") in ("IFrame", "Youtube") for w in widgets)
                has_gallery = any(w.get("classname") == "ImageGallery" for w in widgets)
                iframe_srcs, captions = [], {}
                if (has_iframe or has_gallery) and p.get("slug"):
                    media = await client.get_page_media(p["slug"])
                    iframe_srcs = media["tours"]
                    captions = media.get("captions") or {}
                conv = await convert_page(detail, client, pid, iframe_srcs, captions)
                page = await Page.create(
                    type=PageType.BUILDING, title=title, address=title,
                    content=conv["html"], status=PageStatus.DRAFT,
                    visibility=PageVisibility.GENERAL, source=PageSource.PAPYRS,
                    source_ref=pid, updated_by_id=actor_id,
                )
                await record_audit(
                    actor_id=actor_id, action="migrate", entity_type="page",
                    entity_id=page.id, after={"title": title, "source": "papyrs", "status": "draft"},
                )
                job.created += 1
                if conv["media_pending"]:
                    job.pending_media = (job.pending_media or []) + [
                        {"page_id": pid, "url": u} for u in conv["media_pending"]
                    ]
                break
            except IntegrityError:
                # Another worker/run already created this page — not a failure.
                logger.info("Page %s already migrated (unique constraint) — skipping", pid)
                job.skipped += 1
                break
            except PapyrsAuthError:
                logger.warning("Session cookie expired at page %s — awaiting a fresh one", pid)
                job.state = MigrationState.AWAITING_COOKIE
                job.message = "Papyrs session expired — paste a fresh sessionid to continue."
                await job.save(update_fields=["state", "message"])
                await _wait_while_paused(kind)  # blocks until a new cookie is provided
                # loop retries this same page with the refreshed cookie
            except Exception as exc:  # noqa: BLE001
                logger.warning("Handbook page %s failed: %s", pid, exc)
                job.failed += 1
                job.errors = (job.errors or []) + [{"page_id": pid, "title": title, "error": str(exc)[:200]}]
                break

        job.processed += 1
        # Save ONLY counters — never the whole row — so Pause isn't overwritten.
        await job.save(update_fields=["processed", "created", "failed", "errors", "pending_media"])

    job.state = MigrationState.COMPLETED
    job.finished_at = datetime.now(timezone.utc)
    await job.save()


async def _resolve_images(detail: dict, kb_content: str, client: PapyrsClient, ref: str,
                          img_slots: int) -> list:
    """Image URLs (in gallery order) to place. Reuse the KB's existing images when
    their count matches Papyrs exactly (fast, no download); otherwise re-host every
    gallery image from Papyrs so a page the original import dropped is made whole.
    A failed re-host yields None (assemble flags it); a cookie need raises."""
    if img_slots == 0:
        return []
    kb = existing_image_srcs(kb_content)
    if len(kb) == img_slots:
        return kb  # counts line up — reuse as-is
    urls: list = []
    for i, path in enumerate(gallery_image_paths(detail)):
        ok, url = await _try_rehost(client, path, ref, f"img{i}")  # raises PapyrsAuthError if expired
        urls.append(url if ok else None)
    return urls


async def _resolve_files(file_metas: list, client: PapyrsClient, ref: str) -> list:
    """Re-host each Papyrs attachment (PDF/Word/etc.) to our storage and return a
    file-card per file (None if the re-host failed). Raises PapyrsAuthError if the
    cookie is needed and expired."""
    cards: list = []
    for f in file_metas:
        ok, url = await _try_rehost(client, f["url"], ref, f.get("filename") or "file")
        cards.append(file_card(url, f.get("filename") or "File", f.get("size") or "") if ok else None)
    return cards


async def _resolve_videos(video_metas: list, client: PapyrsClient, ref: str) -> list:
    """Re-host each attached video file to our storage and return an inline
    <video> card per file (None if the re-host failed). Raises PapyrsAuthError if
    the cookie is needed and expired."""
    cards: list = []
    for v in video_metas:
        ok, url = await _try_rehost(client, v["url"], ref, v.get("filename") or "video")
        cards.append(video_card(url, v.get("filename") or "Video") if ok else None)
    return cards


async def _resolve_video_embeds(vids: list, client: PapyrsClient, ref: str) -> list:
    """Resolve each Papyrs Video widget (from the rendered page) to a card, in
    order: an uploaded file is re-hosted into an inline <video>; a YouTube/Vimeo
    Video widget becomes an iframe. None for an empty widget or a failed re-host."""
    cards: list = []
    for v in vids:
        url, is_file = v.get("url"), v.get("is_file")
        if not url:
            cards.append(None); continue
        if is_file:
            ok, hosted = await _try_rehost(client, url, ref, v.get("filename") or "video")
            cards.append(video_card(hosted, v.get("filename") or "Video") if ok else None)
        else:  # a YouTube/Vimeo player dropped into a Video widget
            from app.services.papyrs.reformat import _iframe, _to_embed_url
            cards.append(_iframe(_to_embed_url(url)))
    return cards


async def _reformat_page(page: Page, client: PapyrsClient, slug_by_id: dict, actor_id: int) -> dict:
    """Rebuild ONE already-migrated page's HTML from Papyrs, in place. Verifies
    100% of the text before overwriting — a page that fails verification is left
    untouched. Returns a result dict:
      {"status": "updated", "gaps": [...]}  or  {"status": "skipped", "error": "..."}
    Raises PapyrsAuthError if the session cookie is needed and expired (the caller
    decides whether to pause-and-retry or surface it)."""
    ref = str(page.source_ref)
    detail = await client.get_page(ref)
    template, img_slots, embed_slots, vembed_slots, file_metas, video_metas, ptext, img_ids = build_template(detail)
    slug = slug_by_id.get(ref, "")

    # One rendered-page fetch gives tours (IFrame/Youtube), Video widgets, AND the
    # image captions ("Room 1"…). Fetched whenever the page has any of them, so a
    # gallery's labels aren't missed on an embed-free page.
    need_render = (embed_slots or vembed_slots or img_slots) and slug
    media = await client.get_page_media(slug) if need_render else {"tours": [], "videos": [], "captions": {}}
    embed_srcs = media["tours"]
    captions = media.get("captions") or {}
    img_captions = [captions.get(i) for i in img_ids]  # one label per @@IMG@@ slot, by image id
    images = await _resolve_images(detail, page.content or "", client, ref, img_slots)
    files = await _resolve_files(file_metas, client, ref)
    videos = await _resolve_videos(video_metas, client, ref)
    video_embeds = await _resolve_video_embeds(media["videos"], client, ref)

    res = assemble(template, images, embed_srcs, files, videos, video_embeds, img_captions)
    good, missing = verify_text(ptext, res["content"])  # verify before link embeds
    if not good:
        return {"status": "skipped",
                "error": "text not 100% verified — missing: " + " | ".join(missing)}

    # Dedupe the in-text tour/video links only against embeds we ACTUALLY placed
    # as widget iframes — so a tour that exists only as a text link still embeds.
    content, link_embeds = embed_remaining_links(res["content"], res["placed_embeds"])
    new_html = sanitize_page_html(content)
    page.content = new_html
    try:  # embedding is best-effort (RAG isn't live yet) — never fail on it
        page.embedding = await generate_embedding(build_embedding_text(page.title, new_html))
    except Exception:  # noqa: BLE001
        pass
    await page.save(update_fields=["content", "embedding", "updated_at"])
    await record_audit(
        actor_id=actor_id, action="reformat", entity_type="page",
        entity_id=page.id, after={"title": page.title, "source": "papyrs", "reformatted": True},
    )

    # Comprehensive report — nothing is dropped without being counted here.
    gaps = []
    if res["missing_images"]:
        gaps.append(f"{res['missing_images']} image(s) could not be added")
    if res["missing_embeds"]:
        gaps.append(f"{res['missing_embeds']} embed(s) could not be added")
    if res["missing_files"]:
        gaps.append(f"{res['missing_files']} file(s) could not be added")
    # Uploaded videos = attachment videos (@@VIDEO@@) + Video widgets (@@VEMBED@@).
    total_missing_videos = res["missing_videos"] + res["missing_vembeds"]
    if total_missing_videos:
        gaps.append(f"{total_missing_videos} video(s) could not be added")
    # Embeds present in Papyrs but not readable from the rendered page (e.g. an
    # expired/lagging cookie, or the tour not exposed) — otherwise a tour would be
    # silently dropped, so flag the shortfall explicitly.
    unread_embeds = embed_slots - len(embed_srcs) if embed_slots else 0
    if unread_embeds > 0:
        gaps.append(f"{unread_embeds} tour/embed(s) in Papyrs were not readable "
                    f"from the page — verify (a fresh session cookie usually fixes it)")

    report = {
        "images": {"placed": res["images_used"], "missing": res["missing_images"], "total": res["img_slots"]},
        "embeds": {"placed": res["embeds_placed"] + link_embeds, "missing": res["missing_embeds"],
                   "total": embed_slots, "unreadable": max(0, unread_embeds)},
        "files": {"placed": res["files_placed"], "missing": res["missing_files"], "total": res["file_slots"]},
        "videos": {"placed": res["videos_placed"] + res["vembeds_placed"],
                   "missing": total_missing_videos,
                   "total": res["video_slots"] + res["vembed_slots"]},
    }
    return {"status": "updated", "gaps": gaps, "report": report}


async def _resolve_reformat_target(identifier: str, client: PapyrsClient) -> Page | None:
    """Map a pasted identifier to a migrated Page. Accepts a Papyrs page URL/slug,
    a Papyrs numeric id, our own /knowledge/<id> link, or a bare KB doc number."""
    ident = (identifier or "").strip()
    if not ident:
        return None

    # Our own KB link, e.g. https://kb.livinghigh.com.au/knowledge/18
    m = re.search(r"/knowledge/(\d+)", ident)
    if m:
        return await Page.get_or_none(id=int(m.group(1)))

    # A bare number — try our KB id first, then a Papyrs source_ref.
    if ident.isdigit():
        return (await Page.get_or_none(id=int(ident))
                or await Page.get_or_none(source=PageSource.PAPYRS, source_ref=ident))

    # A Papyrs URL/slug — match against the page list by its trailing slug.
    path = urlparse(ident).path if "://" in ident else ident
    tail = path.rstrip("/").split("/")[-1].lower()
    if not tail:
        return None
    for p in await client.list_pages():
        slug = (p.get("slug") or "").strip().lower()
        if slug and (slug == tail or slug.rstrip("/").split("/")[-1] == tail or slug in ident.lower()):
            return await Page.get_or_none(source=PageSource.PAPYRS, source_ref=str(p.get("id")))
    return None


async def reformat_one(identifier: str, actor_id: int) -> dict:
    """Reformat a single migrated page on demand (used to test/confirm a fix on
    one document). Synchronous; returns a UI-friendly result dict. Uses whatever
    Papyrs session cookie is currently set — if it's expired, says so instead of
    pausing a background job."""
    client = PapyrsClient()
    if not client.is_configured():
        return {"status": "error", "message": "Papyrs is not configured on the server."}

    page = await _resolve_reformat_target(identifier, client)
    if page is None:
        return {"status": "error",
                "message": "Couldn't match that to a migrated page. Paste the Papyrs "
                           "page link, or the KB doc link/number."}
    if page.source != PageSource.PAPYRS or not page.source_ref:
        return {"status": "error",
                "message": f"“{page.title}” isn't a Papyrs-migrated page, so there's "
                           "nothing to re-pull."}

    slug_by_id = {str(p.get("id")): p.get("slug") for p in await client.list_pages()}
    try:
        result = await _reformat_page(page, client, slug_by_id, actor_id)
    except PapyrsAuthError:
        return {"status": "awaiting_cookie", "page_id": page.id, "title": page.title,
                "message": "Papyrs session expired — paste a fresh sessionid above, then try again."}
    except Exception as exc:  # noqa: BLE001
        logger.warning("Single reformat of page %s failed: %s", page.id, exc)
        return {"status": "failed", "page_id": page.id, "title": page.title,
                "message": str(exc)[:300]}
    result.update({"page_id": page.id, "title": page.title})
    return result


async def _run_reformat(actor_id: int) -> None:
    """Re-fix the formatting of already-migrated Papyrs pages, in place. Processes
    the next `_limits[kind]` pages (None = all remaining), resuming by offset
    (job.processed). Verifies 100% of the text before overwriting; a page that
    fails verification is skipped and recorded — never overwritten."""
    kind = MigrationKind.PAPYRS_REFORMAT
    job = await ensure_job(kind)
    client = PapyrsClient()

    # Eligible KB pages: Papyrs-sourced, have a Papyrs id, not a protected page.
    eligible = (
        await Page.filter(source=PageSource.PAPYRS, source_ref__isnull=False)
        .exclude(id__in=REFORMAT_PROTECTED_IDS)
        .order_by("id")
    )
    job.total = len(eligible)
    if job.processed > job.total:      # list shrank (or a fresh run) — restart
        job.processed = job.updated = job.skipped = job.failed = 0
        job.errors = []
    await job.save()

    # Papyrs id -> slug, for the rendered-page embed lookup (built once).
    slug_by_id = {str(p.get("id")): p.get("slug") for p in await client.list_pages()}

    limit = _limits.get(kind.value)         # None => run to the end
    offset = job.processed
    batch = eligible[offset:] if limit is None else eligible[offset: offset + limit]

    for page in batch:
        await _wait_while_paused(kind)
        pid, title = page.id, (page.title or f"#{page.id}")
        while True:  # retry the same page across a cookie refresh
            try:
                res = await _reformat_page(page, client, slug_by_id, actor_id)
                if res["status"] == "skipped":
                    job.skipped += 1
                    job.errors = (job.errors or []) + [{
                        "page_id": pid, "title": title, "error": res["error"],
                    }]
                else:
                    job.updated += 1
                    # Applied, but surface anything that couldn't be added (never silent).
                    if res["gaps"]:
                        job.errors = (job.errors or []) + [{
                            "page_id": pid, "title": title,
                            "error": "applied, but " + "; ".join(res["gaps"]) + " — add manually",
                        }]
                break
            except PapyrsAuthError:
                logger.warning("Reformat: session expired at page %s — awaiting a fresh cookie", pid)
                job.state = MigrationState.AWAITING_COOKIE
                job.message = "Papyrs session expired — paste a fresh sessionid to continue."
                await job.save(update_fields=["state", "message"])
                await _wait_while_paused(kind)  # blocks until a new cookie is provided
                # loop retries this same page with the refreshed cookie
            except Exception as exc:  # noqa: BLE001
                logger.warning("Reformat page %s failed: %s", pid, exc)
                job.failed += 1
                job.errors = (job.errors or []) + [{"page_id": pid, "title": title, "error": str(exc)[:200]}]
                break

        job.processed += 1
        await job.save(update_fields=["processed", "updated", "skipped", "failed", "errors"])

    # More pages remain after a limited batch -> leave it resumable (Resume/Run).
    job.state = (MigrationState.COMPLETED if job.processed >= job.total
                 else MigrationState.PAUSED)
    job.message = None
    job.finished_at = datetime.now(timezone.utc)
    await job.save(update_fields=["state", "message", "finished_at"])
    logger.info("Handbook migration done: created=%d failed=%d", job.created, job.failed)