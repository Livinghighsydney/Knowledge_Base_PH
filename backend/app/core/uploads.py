"""Upload content-type validation by magic bytes.

The upload endpoints previously trusted the client-supplied Content-Type, so a
caller could send an HTML/SVG payload labelled `image/png`. We instead sniff the
real type from the file's leading bytes and reject anything that isn't a genuine
raster image / video. SVG is refused outright — it's XML that can carry script.
"""
from __future__ import annotations

from fastapi import HTTPException, status

# mime -> canonical file extension (used to build the storage key, so we never
# echo an attacker-chosen filename/extension into the object key).
MIME_EXT = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/gif": ".gif",
    "image/webp": ".webp",
    "image/bmp": ".bmp",
    "video/mp4": ".mp4",
    "video/webm": ".webm",
    "video/quicktime": ".mov",
    # Documents (attachments)
    "application/pdf": ".pdf",
    # Word
    "application/msword": ".doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
    # Excel
    "application/vnd.ms-excel": ".xls",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
    # PowerPoint
    "application/vnd.ms-powerpoint": ".ppt",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": ".pptx",
    # Other office / text documents
    "application/rtf": ".rtf",
    "text/csv": ".csv",
}

# OOXML (PK-zipped) office documents are told apart by the folder each stores its
# parts under (word/, xl/, ppt/) — the folder path is written verbatim in the ZIP
# local-file headers, so it shows up in the leading bytes.
_OOXML_MARKERS = (
    (b"word/", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
    (b"xl/", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
    (b"ppt/", "application/vnd.openxmlformats-officedocument.presentationml.presentation"),
)

# Legacy OLE compound documents (.doc/.xls/.ppt) share one magic number and are
# disambiguated by the presence of a well-known stream name in the compound
# directory (stored UTF-16LE).
_OLE_MARKERS = (
    ("Workbook", "application/vnd.ms-excel"),
    ("Book", "application/vnd.ms-excel"),
    ("PowerPoint Document", "application/vnd.ms-powerpoint"),
    ("WordDocument", "application/msword"),
)


def detect_media_type(data: bytes) -> str | None:
    """Return the real media type from magic bytes, or None if unrecognized."""
    if len(data) < 12:
        return None
    b = data

    # Reject text/XML-based payloads (SVG, HTML) up front — an <svg>/<html>/<?xml
    # sniffed as an image is the classic stored-XSS vector.
    head = b[:256].lstrip(b" \t\r\n\xef\xbb\xbf").lower()
    if head.startswith((b"<?xml", b"<svg", b"<html", b"<!doctype")):
        return None

    if b[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if b[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if b[:6] in (b"GIF87a", b"GIF89a"):
        return "image/gif"
    if b[:4] == b"RIFF" and b[8:12] == b"WEBP":
        return "image/webp"
    if b[:2] == b"BM":
        return "image/bmp"
    if b[:4] == b"\x1aE\xdf\xa3":
        return "video/webm"
    if b[4:8] == b"ftyp":
        brand = b[8:12]
        if brand[:2] in (b"qt",):
            return "video/quicktime"
        return "video/mp4"
    # Documents
    if b[:5] == b"%PDF-":
        return "application/pdf"
    if b[:5] == b"{\\rtf":
        return "application/rtf"
    if b[:8] == b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1":  # OLE compound (legacy .doc/.xls/.ppt)
        window = data[:200000]
        for name, mime in _OLE_MARKERS:
            if name.encode("utf-16-le") in window:
                return mime
        return "application/msword"  # genuine office doc; default to Word
    if b[:4] == b"PK\x03\x04":  # ZIP container — accept real OOXML office docs only
        window = data[:200000]
        for marker, mime in _OOXML_MARKERS:
            if marker in window:
                return mime
        return None

    # Plain-text formats (CSV/TSV/text). Markup (HTML/SVG/XML) was already rejected
    # up top, so any remaining well-formed UTF-8 text is treated as a CSV document.
    try:
        data.decode("utf-8")
    except UnicodeDecodeError:
        return None
    return "text/csv"


def validate_upload(data: bytes, allowed_prefixes: tuple[str, ...]) -> str:
    """Sniff `data`, ensure it's an allowed type, and return the trusted mime.

    Raises 415 if the bytes don't match a supported image/video signature (or are
    an SVG/HTML-ish payload). Callers should store using the returned mime and
    MIME_EXT[...] rather than any client-provided value.
    """
    detected = detect_media_type(data)
    if detected is None or not detected.startswith(allowed_prefixes):
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Unsupported or unrecognized file type.",
        )
    return detected
