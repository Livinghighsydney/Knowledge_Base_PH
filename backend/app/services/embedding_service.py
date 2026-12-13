"""Embedding generation for pages (live propagation).

Called synchronously whenever a page is saved, so the store is always ready to
be searched the moment content changes. Returns None until an embeddings
provider is wired — that (plus the pgvector column + ANN index + similarity
search) lands with the Chat/RAG module. This module is the single seam where
the provider call gets plugged in.
"""
import re

from app.core.logging import get_logger

logger = get_logger(__name__)

_TAG_RE = re.compile(r"<[^>]+>")


def build_embedding_text(title: str, content: str | None) -> str:
    """Flatten a page's title + (de-HTML'd) content into embeddable text."""
    body = _TAG_RE.sub(" ", content or "")
    return f"{title}\n\n{body}".strip()


async def generate_embedding(text: str) -> list[float] | None:
    if not text or not text.strip():
        return None
    # Provider not configured yet. The hook stays here so page saves already
    # call it; the RAG module fills in the actual embeddings API call.
    logger.debug("Embedding requested (%d chars) — provider not configured, skipping", len(text))
    return None
