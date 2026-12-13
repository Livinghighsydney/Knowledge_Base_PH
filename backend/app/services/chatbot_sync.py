"""Fire-and-forget sync: pushes a saved page to the chatbot for re-embedding."""
from __future__ import annotations
import logging
import httpx
from app.core.config import settings
from app.models.page import Page

logger = logging.getLogger(__name__)


async def notify(page: Page) -> None:
    if not settings.chatbot_url or not settings.chatbot_api_key:
        return
    try:
        async with httpx.AsyncClient() as client:
            await client.post(
                f"{settings.chatbot_url.rstrip('/')}/internal/sync-page",
                json={
                    "id": page.id,
                    "title": page.title,
                    "type": page.type.value,
                    "visibility": page.visibility.value,
                    "content": page.content or "",
                },
                headers={"X-Chatbot-API-Key": settings.chatbot_api_key},
                timeout=5,
            )
        logger.info("Chatbot sync triggered | page=%s", page.id)
    except Exception:
        logger.warning("Chatbot sync failed | page=%s", page.id, exc_info=True)
