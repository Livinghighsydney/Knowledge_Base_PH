import { useEffect, useRef, useState } from "react";
import { listChildren } from "../../api/pages.js";

// Replaces window.prompt for link insertion in the rich-text editor.
// Shows two sections: a URL field (external links) and a sub-pages list
// (child pages of the current page). Scoped to children only — authors
// link to siblings/external URLs manually.
//
// Props:
//   editor    — Tiptap editor instance
//   pageId    — current page being edited (null when creating)
//   onClose   — called when the popover should dismiss
export default function LinkPickerPopover({ editor, pageId, onClose }) {
  const inputRef = useRef(null);
  const wrapRef = useRef(null);
  const [url, setUrl] = useState(editor.getAttributes("link").href || "");
  const [children, setChildren] = useState([]);

  // Pre-fetch sub-pages once on mount.
  useEffect(() => {
    if (pageId) {
      listChildren(pageId).then(setChildren).catch(() => setChildren([]));
    }
  }, [pageId]);

  // Auto-focus the URL input.
  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  // Close on outside click or Escape.
  useEffect(() => {
    const onDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) onClose();
    };
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const applyUrl = (href) => {
    const chain = editor.chain().focus().extendMarkRange("link");
    if (!href) {
      chain.unsetLink().run();
    } else {
      chain.setLink({ href: normalizeUrl(href) }).run();
    }
    onClose();
  };

  const onSubmit = (e) => {
    e.preventDefault();
    applyUrl(url.trim());
  };

  const removeLink = () => {
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    onClose();
  };

  return (
    <div className="link-picker" ref={wrapRef}>
      {/* External URL */}
      <form className="link-picker__form" onSubmit={onSubmit}>
        <input
          ref={inputRef}
          className="link-picker__input"
          type="text"
          placeholder="Paste a URL…"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          spellCheck={false}
        />
        <button type="submit" className="link-picker__apply">Apply</button>
        {editor.isActive("link") && (
          <button type="button" className="link-picker__remove" onClick={removeLink}>
            Remove
          </button>
        )}
      </form>

      {/* Sub-pages (only when there are children to link to) */}
      {children.length > 0 && (
        <div className="link-picker__subpages">
          <p className="link-picker__subpages-label">Sub-pages</p>
          <ul className="link-picker__subpages-list">
            {children.map((child) => (
              <li key={child.id}>
                <button
                  type="button"
                  className="link-picker__subpage-btn"
                  onClick={() => applyUrl(`/knowledge/${child.id}`)}
                >
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                  </svg>
                  {child.title}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function normalizeUrl(url) {
  const u = url.trim();
  if (/^(https?:|mailto:|tel:|\/)/i.test(u)) return u;
  return `https://${u}`;
}
