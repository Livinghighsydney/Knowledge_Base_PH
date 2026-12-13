"""Server-side HTML sanitization for page content (stored-XSS defence).

Every path that writes a Page.content — in-app authoring, Google import, and any
future importer — runs its HTML through `sanitize_page_html` so the knowledge
store never persists executable markup. This is the single trust boundary: the
staff dashboard renders via Tiptap (which already drops scripts), but the store
also feeds the chat widget and future consumers that may use innerHTML, so the
data itself must be safe at rest.

Policy: an allowlist matching what the Tiptap editor can produce (formatting,
links, images, tables, and *iframe embeds from a fixed set of hosts*). Scripts,
event handlers, styles, and unknown URL schemes (javascript:, data:text/html)
are removed.
"""
from __future__ import annotations

import re
from urllib.parse import urlparse

import bleach
from bleach.css_sanitizer import CSSSanitizer

from app.core.logging import get_logger

logger = get_logger(__name__)

# Inline CSS properties the editor legitimately produces (text alignment, text
# colour, highlight colour, and the image's width). Everything else in a style
# attribute is dropped; dangerous constructs (url(), expression()) never match.
_CSS_SANITIZER = CSSSanitizer(
    allowed_css_properties=[
        "text-align", "color", "background-color",
        "font-weight", "font-style", "text-decoration",
        # Thumbnail box: how the image fills its width×height and which part
        # shows when cropped. Values are keywords/percentages — no url()/expr().
        "object-fit", "object-position",
    ]
)

# Tags the editor can render. `iframe`/`img` are allowed but their src is
# validated by the attribute callback below.
ALLOWED_TAGS = [
    "p", "br", "h1", "h2", "h3", "h4", "strong", "b", "em", "i", "u", "s",
    "ul", "ol", "li", "blockquote", "a", "table", "thead", "tbody", "tr",
    "td", "th", "hr", "img", "iframe", "video", "code", "pre", "span", "mark",
]

# URL schemes permitted on links.
SAFE_SCHEMES = frozenset({"http", "https", "mailto", "tel"})

# Registrable domains allowed as iframe embed sources (matched as suffix, so
# subdomains are covered). Derived from the embeds actually used in the KB:
# RICOH360 virtual tours, YouTube, Vimeo, theta360, Matterport, Google maps/docs.
ALLOWED_IFRAME_HOSTS = frozenset({
    "ricoh360.com", "ricohtours.com", "theta360.com", "theta360.biz",
    "youtube.com", "youtube-nocookie.com", "youtu.be",
    "vimeo.com", "player.vimeo.com",
    "matterport.com",
    "google.com", "docs.google.com", "drive.google.com",
})

# Static (non-URL) attributes allowed per tag. `style` is allowed on text tags
# and sanitized down to the safe property set by _CSS_SANITIZER; `data-align`
# carries image alignment.
_SAFE_ATTRS: dict[str, set[str]] = {
    # `class` + data-name/data-size carry the file-attachment card (PDF/Word).
    "a": {"href", "title", "target", "rel", "style", "class", "data-name", "data-size"},
    "img": {"src", "alt", "title", "width", "height", "data-align",
            "data-caption", "data-fit", "data-pos", "style"},
    "iframe": {"src", "width", "height", "frameborder", "allowfullscreen",
               "allow", "loading"},
    # Uploaded video player. `src` scheme-validated below; width persists the
    # chosen size. Boolean/loading attrs are static and safe.
    "video": {"src", "width", "height", "controls", "preload", "playsinline",
              "class"},
    "td": {"colspan", "rowspan", "style"},
    "th": {"colspan", "rowspan", "style"},
    "span": {"class", "style", "data-ext"},
    "mark": {"style"},
    "p": {"style"},
    "h1": {"style"},
    "h2": {"style"},
    "h3": {"style"},
    "h4": {"style"},
    "li": {"style"},
    "blockquote": {"style"},
    "code": {"class"},
    "pre": {"class"},
}

# Script/style/head blocks are dropped wholesale (tag *and* text) before bleach,
# which would otherwise keep their inner text as visible content.
_DROP_BLOCKS = re.compile(
    r"<(script|style|head|title)\b[^>]*>.*?</\1>", re.IGNORECASE | re.DOTALL
)

# Belt-and-suspenders: blank any style attribute still carrying CSS expression()
# (dead IE-only tech the CSS sanitizer keeps as an unknown value). Only touches
# style="…", never body text.
_EXPRESSION_STYLE = re.compile(r'style="[^"]*expression\s*\([^"]*"', re.IGNORECASE)


def _scheme_ok(value: str) -> bool:
    try:
        scheme = urlparse(value.strip()).scheme.lower()
    except ValueError:
        return False
    # Relative URLs (no scheme) are safe for href links (e.g. /knowledge/123).
    return scheme == "" or scheme in SAFE_SCHEMES


def _img_src_ok(value: str) -> bool:
    """img/video src must be an absolute http(s) URL — no blob refs, no relative paths."""
    try:
        scheme = urlparse(value.strip()).scheme.lower()
    except ValueError:
        return False
    return scheme in ("http", "https")


def _iframe_host_ok(value: str) -> bool:
    try:
        parsed = urlparse(value.strip())
    except ValueError:
        return False
    if parsed.scheme.lower() not in ("http", "https"):
        return False
    host = (parsed.hostname or "").lower()
    return any(host == h or host.endswith("." + h) for h in ALLOWED_IFRAME_HOSTS)


def _attr_ok(tag: str, name: str, value: str) -> bool:
    """bleach attribute filter — decides whether to keep tag[name]=value."""
    name = name.lower()
    if name.startswith("on"):  # onclick, onerror, onload, …
        return False
    allowed = _SAFE_ATTRS.get(tag)
    if allowed is None or name not in allowed:
        return False
    if tag == "iframe" and name == "src":
        return _iframe_host_ok(value)
    if tag in ("img", "video") and name == "src":
        return _img_src_ok(value)
    if name in ("href", "src"):
        return _scheme_ok(value)
    return True


# Matches src="..." on img and video tags (both quote styles).
_MEDIA_SRC_RE = re.compile(
    r"""<(?:img|video)\b[^>]*\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')""",
    re.IGNORECASE,
)


def find_invalid_img_srcs(html: str | None) -> list[str]:
    """Return any img/video src values that are not absolute http(s) URLs.

    Called before saving so the controller can reject with a clear error rather
    than silently stripping the broken references.
    """
    if not html:
        return []
    bad: list[str] = []
    for m in _MEDIA_SRC_RE.finditer(html):
        src = m.group(1) if m.group(1) is not None else (m.group(2) or "")
        if not _img_src_ok(src):
            bad.append(src)
    return bad


def sanitize_page_html(html: str | None) -> str | None:
    """Return a sanitized copy of `html` safe to store and render. None/empty in
    → same out."""
    if not html:
        return html
    pre = _DROP_BLOCKS.sub("", html)
    cleaned = bleach.clean(
        pre,
        tags=ALLOWED_TAGS,
        attributes=_attr_ok,
        protocols=list(SAFE_SCHEMES),
        css_sanitizer=_CSS_SANITIZER,
        strip=True,
        strip_comments=True,
    )
    cleaned = _EXPRESSION_STYLE.sub('style=""', cleaned)
    return cleaned.strip()
