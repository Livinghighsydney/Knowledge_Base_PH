"""Internal endpoint — chatbot reads all RAG-eligible pages.

Protected by X-Chatbot-API-Key header (shared secret, set via CHATBOT_API_KEY
env var). Never exposed to browsers or regular staff; no JWT needed.

RAG eligibility rules (same as the comment in models/page.py):
  - status = PUBLISHED
  - visibility = GENERAL
  - archived_at IS NULL
  - type != WORDPRESS  (synced content is noisy / not handbook)
"""
from __future__ import annotations

from fastapi import APIRouter, Header, HTTPException

from app.core.config import settings
from app.models.enums import PageStatus, PageType, PageVisibility
from app.models.page import Page

router = APIRouter()


def _require_chatbot_key(x_chatbot_api_key: str = Header("")) -> None:
    if not settings.chatbot_api_key:
        raise HTTPException(503, "Chatbot integration not configured (CHATBOT_API_KEY not set)")
    if x_chatbot_api_key != settings.chatbot_api_key:
        raise HTTPException(401, "Invalid chatbot API key")


@router.get("/pages")
async def list_rag_pages(
    _: None = None,
    x_chatbot_api_key: str = Header(""),
) -> list[dict]:
    """Return all pages eligible for RAG ingestion.

    The chatbot calls this once during bulk ingestion and again on webhook-
    triggered re-syncs. Returns the full content (raw HTML) so the chatbot's
    chunker can strip/parse it without a second round-trip.
    """
    _require_chatbot_key(x_chatbot_api_key)

    pages = (
        await Page.filter(archived_at__isnull=True)
        .exclude(type=PageType.WORDPRESS)
        .all()
    )

    return [
        {
            "id": p.id,
            "title": p.title,
            "type": p.type.value,
            "status": p.status.value,
            "visibility": p.visibility.value,
            "content": p.content or "",
            "address": p.address,
            "suburb": p.suburb,
            "updated_at": p.updated_at.isoformat(),
        }
        for p in pages
    ]
