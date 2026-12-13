"""Sanitizer + validator for the Papyrs-style page-builder layout JSON.

A layout is stored on Module.layout / DepartmentSection.layout and has the shape:

    {
      "version": 1,
      "rows": [
        {"id": "...", "cols": 1|2|3, "columns": [[block, ...], ...]}
      ]
    }

    block = {"id": "...", "type": "<widget>", "props": {...}}

This is the single trust boundary for that data: unknown widget types are
dropped, rich-text props run through the same `sanitize_page_html` used for
document content, image/file sources are scheme-checked, and structural fields
are coerced to safe ranges. Anything malformed is discarded rather than trusted.
"""
from __future__ import annotations

import re

import bleach

from app.services.sanitize import _scheme_ok, sanitize_page_html

_ALLOWED_TYPES = {
    "heading", "text", "image", "divider",
    "navigation", "form", "gadget", "social", "attachment",
    "checklist", "table", "discussion", "video", "code", "calendar",
    "page_link",
}

_PAGE_LINK_STYLES = frozenset({"heading", "subheading", "card", "inline"})

_MAX_ROWS = 200
_MAX_BLOCKS_PER_COL = 200

_DATE_PAT = re.compile(r"^\d{4}-\d{2}-\d{2}$")

_FIELD_TYPES = frozenset({
    "text", "email", "tel", "number", "date", "textarea", "select", "radio", "checkbox"
})
_SOCIAL_PLATFORMS = frozenset({
    "youtube", "vimeo", "twitter", "instagram", "linkedin", "facebook", "tiktok"
})
_CODE_LANGS = frozenset({
    "plain", "javascript", "typescript", "python", "html", "css", "sql",
    "json", "yaml", "bash", "php", "go", "rust", "java", "csharp", "ruby",
})


def _plain_text(value: object, limit: int = 500) -> str:
    """Strip all markup — used for headings, labels, plain fields."""
    if not isinstance(value, str):
        return ""
    return bleach.clean(value, tags=[], strip=True).strip()[:limit]


def _clean_block(block: object) -> dict | None:  # noqa: PLR0911, PLR0912, PLR0915
    if not isinstance(block, dict):
        return None
    btype = block.get("type")
    if btype not in _ALLOWED_TYPES:
        return None
    bid = str(block.get("id") or "")[:64]
    props = block.get("props") if isinstance(block.get("props"), dict) else {}
    out: dict = {}

    if btype == "heading":
        level = props.get("level")
        font_size = props.get("fontSize")
        docs_in = props.get("docs") if isinstance(props.get("docs"), list) else []
        docs: list[dict] = []
        for d in docs_in[:100]:
            if not isinstance(d, dict):
                continue
            pid = d.get("page_id")
            if not isinstance(pid, (int, float)) or int(pid) <= 0:
                continue
            docs.append({
                "page_id": int(pid),
                "title": _plain_text(d.get("title"), 200),
            })
        out = {
            "text": _plain_text(props.get("text"), 240),
            "level": level if level in (1, 2, 3, 4) else 2,
            "align": props.get("align") if props.get("align") in ("left", "center", "right") else "left",
            "color": _plain_text(props.get("color"), 30) if isinstance(props.get("color"), str) else "",
            "icon": _plain_text(props.get("icon"), 20) if isinstance(props.get("icon"), str) else "",
            "underline": bool(props.get("underline")),
            "fontSize": int(font_size) if isinstance(font_size, (int, float)) and 8 <= font_size <= 120 else None,
            "dropdown": bool(props.get("dropdown")),
            "docs": docs,
        }

    elif btype == "text":
        out = {"html": sanitize_page_html(props.get("html")) or ""}

    elif btype == "image":
        src = props.get("src")
        if not isinstance(src, str) or (src and not _scheme_ok(src)):
            return None
        width = props.get("width")
        out = {
            "src": src.strip(),
            "alt": _plain_text(props.get("alt"), 240),
            "width": width if isinstance(width, int) and 0 < width <= 4000 else None,
        }

    elif btype == "divider":
        out = {}

    elif btype == "navigation":
        links_in = props.get("links") if isinstance(props.get("links"), list) else []
        links = []
        for lnk in links_in[:50]:
            if not isinstance(lnk, dict):
                continue
            url = lnk.get("url", "")
            if not isinstance(url, str) or (url and not _scheme_ok(url)):
                continue
            links.append({
                "id": str(lnk.get("id") or "")[:64],
                "label": _plain_text(lnk.get("label"), 120),
                "url": url.strip(),
                "newTab": bool(lnk.get("newTab")),
            })
        out = {"links": links}

    elif btype == "form":
        fields_in = props.get("fields") if isinstance(props.get("fields"), list) else []
        fields = []
        for f in fields_in[:30]:
            if not isinstance(f, dict):
                continue
            ftype = f.get("type") if f.get("type") in _FIELD_TYPES else "text"
            opts_in = f.get("options") if isinstance(f.get("options"), list) else []
            fields.append({
                "id": str(f.get("id") or "")[:64],
                "type": ftype,
                "label": _plain_text(f.get("label"), 200),
                "placeholder": _plain_text(f.get("placeholder"), 200),
                "required": bool(f.get("required")),
                "options": [_plain_text(o, 120) for o in opts_in[:20]],
            })
        out = {
            "title": _plain_text(props.get("title"), 200),
            "fields": fields,
            "submit_label": _plain_text(props.get("submit_label"), 100) or "Submit",
        }

    elif btype == "gadget":
        embed = sanitize_page_html(props.get("embed")) or ""
        height_raw = props.get("height")
        height = (
            int(height_raw)
            if isinstance(height_raw, (int, float)) and 100 <= height_raw <= 2000
            else 400
        )
        out = {"embed": embed, "height": height}

    elif btype == "social":
        platform = (
            props.get("platform")
            if props.get("platform") in _SOCIAL_PLATFORMS
            else "youtube"
        )
        url = props.get("url", "")
        if not isinstance(url, str) or (url and not _scheme_ok(url)):
            return None
        out = {"platform": platform, "url": url.strip()}

    elif btype == "attachment":
        files_in = props.get("files") if isinstance(props.get("files"), list) else []
        files = []
        for f in files_in[:20]:
            if not isinstance(f, dict):
                continue
            url = f.get("url", "")
            if not isinstance(url, str) or (url and not _scheme_ok(url)):
                continue
            files.append({
                "id": str(f.get("id") or "")[:64],
                "name": _plain_text(f.get("name"), 255),
                "url": url.strip(),
                "size": int(f.get("size") or 0),
                "ext": _plain_text(f.get("ext"), 10),
                "type": _plain_text(f.get("type"), 60),
            })
        out = {"files": files}

    elif btype == "checklist":
        items_in = props.get("items") if isinstance(props.get("items"), list) else []
        items = []
        for it in items_in[:100]:
            if not isinstance(it, dict):
                continue
            items.append({
                "id": str(it.get("id") or "")[:64],
                "text": _plain_text(it.get("text"), 500),
                "checked": bool(it.get("checked")),
            })
        out = {
            "title": _plain_text(props.get("title"), 200),
            "items": items,
        }

    elif btype == "table":
        headers_in = props.get("headers") if isinstance(props.get("headers"), list) else []
        rows_in = props.get("rows") if isinstance(props.get("rows"), list) else []
        headers = [_plain_text(h, 200) for h in headers_in[:8]]
        cols = len(headers)
        rows = []
        for row in rows_in[:200]:
            if not isinstance(row, list):
                continue
            rows.append([_plain_text(cell, 500) for cell in row[:cols]])
        out = {"headers": headers, "rows": rows}

    elif btype == "discussion":
        out = {}

    elif btype == "video":
        src = props.get("src", "")
        if not isinstance(src, str) or (src and not _scheme_ok(src)):
            return None
        out = {
            "src": src.strip(),
            "caption": _plain_text(props.get("caption"), 240),
            "type": "upload" if props.get("type") == "upload" else "url",
        }

    elif btype == "code":
        code_val = props.get("code")
        if not isinstance(code_val, str):
            code_val = ""
        language = (
            props.get("language")
            if props.get("language") in _CODE_LANGS
            else "plain"
        )
        out = {"code": code_val[:50_000], "language": language}

    elif btype == "calendar":
        events_in = props.get("events") if isinstance(props.get("events"), list) else []
        events = []
        for ev in events_in[:100]:
            if not isinstance(ev, dict):
                continue
            date = ev.get("date", "")
            if not isinstance(date, str) or not _DATE_PAT.match(date):
                continue
            events.append({
                "id": str(ev.get("id") or "")[:64],
                "title": _plain_text(ev.get("title"), 200),
                "date": date,
                "description": _plain_text(ev.get("description"), 500),
            })
        out = {
            "title": _plain_text(props.get("title"), 200),
            "events": events,
        }

    elif btype == "page_link":
        page_id_raw = props.get("page_id")
        # Must be a positive integer
        if not isinstance(page_id_raw, (int, float)) or int(page_id_raw) <= 0:
            return None
        style = props.get("style")
        size_raw = props.get("size")
        out = {
            "page_id": int(page_id_raw),
            "label": _plain_text(props.get("label"), 200),
            "style": style if style in _PAGE_LINK_STYLES else "heading",
            # _title is a display-only cache of the document title at link time;
            # it is safe plain text and we preserve it so the view doesn't need
            # an extra API call to show a label.
            "_title": _plain_text(props.get("_title"), 200),
            "size": int(size_raw) if isinstance(size_raw, (int, float)) and 20 <= size_raw <= 300 else 100,
            "color": _plain_text(props.get("color"), 30) if isinstance(props.get("color"), str) else "",
            "bg": _plain_text(props.get("bg"), 30) if isinstance(props.get("bg"), str) else "",
        }

    return {"id": bid, "type": btype, "props": out}


def sanitize_layout(layout: object) -> dict | None:
    """Return a safe, well-formed layout, or None for empty/invalid input."""
    if not layout or not isinstance(layout, dict):
        return None
    rows_in = layout.get("rows")
    if not isinstance(rows_in, list):
        rows_in = []

    rows: list[dict] = []
    for row in rows_in[:_MAX_ROWS]:
        if not isinstance(row, dict):
            continue
        cols = row.get("cols")
        cols = cols if cols in (1, 2, 3) else 1
        columns_in = row.get("columns")
        if not isinstance(columns_in, list):
            columns_in = []
        columns: list[list[dict]] = []
        for col in columns_in[:cols]:
            blocks = []
            if isinstance(col, list):
                for b in col[:_MAX_BLOCKS_PER_COL]:
                    cleaned = _clean_block(b)
                    if cleaned is not None:
                        blocks.append(cleaned)
            columns.append(blocks)
        while len(columns) < cols:
            columns.append([])
        rows.append({
            "id": str(row.get("id") or "")[:64],
            "cols": cols,
            "columns": columns,
        })

    # Sanitise the doc-list ordering (headings + doc refs below the canvas).
    list_items: list[dict] = []
    for item in (layout.get("list_items") or [])[:500]:
        if not isinstance(item, dict):
            continue
        itype = item.get("type")
        iid = str(item.get("id") or "")[:64]
        if itype == "heading":
            list_items.append({
                "type": "heading",
                "id": iid,
                "text": _plain_text(item.get("text"), 200),
                "dropdown": bool(item.get("dropdown")),
            })
        elif itype == "doc_ref":
            doc_id_raw = item.get("doc_id")
            if isinstance(doc_id_raw, (int, float)) and int(doc_id_raw) > 0:
                list_items.append({
                    "type": "doc_ref",
                    "id": iid,
                    "doc_id": int(doc_id_raw),
                })

    if not rows and not list_items:
        return None
    result: dict = {"version": 1, "rows": rows}
    if list_items:
        result["list_items"] = list_items
    return result
