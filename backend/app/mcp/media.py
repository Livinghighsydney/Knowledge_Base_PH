"""Extract safe marketing media (Cloudinary photos + 360° tours) and plain-text
description from a page's stored HTML content.

Photos and 360°/virtual-tour embeds are not separate columns — staff embed them
inside the rich-text `content` (``<img src=cloudinary…>`` and ``<iframe
src=ricoh360…>``). The MCP `get_property` tool surfaces them as clean URL lists.

Everything here is allowlist-based: we only ever emit image URLs served from our
Cloudinary cloud and iframe URLs from a fixed set of 360°/tour hosts. Arbitrary
third-party URLs embedded in the HTML are ignored, so this can't be used to leak
tracking pixels or smuggle links.
"""
from __future__ import annotations

import re
from html.parser import HTMLParser
from urllib.parse import urlparse

from app.core.config import settings

# Hosts whose iframes are treated as 360°/virtual tours (RICOH360, THETA,
# Matterport). Intentionally narrower than the editor's iframe allowlist — we do
# NOT surface YouTube/Vimeo/Google embeds as "360° images".
TOUR_360_HOSTS = frozenset({
    "ricoh360.com", "ricohtours.com", "theta360.com", "theta360.biz",
    "matterport.com",
})

_CLOUDINARY_HOST = "res.cloudinary.com"

# Block-level tags that should force a line break when flattening HTML to text.
_BLOCK_TAGS = frozenset({
    "p", "br", "div", "li", "tr", "h1", "h2", "h3", "h4", "h5", "h6",
    "blockquote", "pre", "ul", "ol", "table",
})
_WS = re.compile(r"[ \t]+")
_MULTINEWLINE = re.compile(r"\n{3,}")


def _host(url: str) -> str:
    try:
        return (urlparse(url.strip()).hostname or "").lower()
    except ValueError:
        return ""


def _is_cloudinary_photo(url: str) -> bool:
    """True only for image URLs served from our own Cloudinary cloud."""
    host = _host(url)
    if host != _CLOUDINARY_HOST:
        return False
    # If we know our cloud name, require the URL to live under it — so an
    # <img> pointing at a *different* Cloudinary account isn't surfaced.
    cloud = settings.cloudinary_cloud_name
    if cloud:
        try:
            path = urlparse(url.strip()).path.lstrip("/")
        except ValueError:
            return False
        return path.startswith(f"{cloud}/")
    return True


def _is_360_tour(url: str) -> bool:
    host = _host(url)
    if not host:
        return False
    return any(host == h or host.endswith("." + h) for h in TOUR_360_HOSTS)


class _MediaParser(HTMLParser):
    """Collects Cloudinary <img> URLs, 360° <iframe> URLs, and visible text."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.photos: list[str] = []
        self.tours: list[str] = []
        self._text: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        a = {k.lower(): (v or "") for k, v in attrs}
        if tag == "img":
            src = a.get("src", "")
            if _is_cloudinary_photo(src) and src not in self.photos:
                self.photos.append(src)
        elif tag == "iframe":
            src = a.get("src", "")
            if _is_360_tour(src) and src not in self.tours:
                self.tours.append(src)
        if tag in _BLOCK_TAGS:
            self._text.append("\n")

    def handle_endtag(self, tag: str) -> None:
        if tag in _BLOCK_TAGS:
            self._text.append("\n")

    def handle_data(self, data: str) -> None:
        self._text.append(data)

    def text(self) -> str:
        raw = "".join(self._text)
        # Collapse runs of spaces/tabs, trim each line, squeeze blank lines.
        lines = [_WS.sub(" ", ln).strip() for ln in raw.split("\n")]
        joined = "\n".join(lines)
        return _MULTINEWLINE.sub("\n\n", joined).strip()


def extract_media_and_text(content: str | None) -> tuple[list[str], list[str], str]:
    """Return ``(photos, tours_360, description_text)`` parsed from page HTML.

    ``photos`` are Cloudinary image URLs; ``tours_360`` are RICOH360/THETA/
    Matterport iframe URLs; ``description_text`` is the content flattened to
    readable plain text (markup stripped).
    """
    if not content:
        return [], [], ""
    parser = _MediaParser()
    parser.feed(content)
    parser.close()
    return parser.photos, parser.tours, parser.text()
