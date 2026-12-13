import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import { listComments, createComment, deleteComment } from "../../api/comments.js";
import { submitForm } from "../../api/forms.js";
import { listPages } from "../../api/pages.js";
import { uploadMedia, proxyFileUrl } from "../../api/media.js";
import { useAuth } from "../../context/AuthContext.jsx";
import hljs from "highlight.js/lib/core";
import hljsJS from "highlight.js/lib/languages/javascript";
import hljsTS from "highlight.js/lib/languages/typescript";
import hljsPY from "highlight.js/lib/languages/python";
import hljsCSS from "highlight.js/lib/languages/css";
import hljsHTML from "highlight.js/lib/languages/xml";
import hljsSQL from "highlight.js/lib/languages/sql";
import hljsBash from "highlight.js/lib/languages/bash";
import hljsJSON from "highlight.js/lib/languages/json";
hljs.registerLanguage("javascript", hljsJS);
hljs.registerLanguage("typescript", hljsTS);
hljs.registerLanguage("python", hljsPY);
hljs.registerLanguage("css", hljsCSS);
hljs.registerLanguage("html", hljsHTML);
hljs.registerLanguage("sql", hljsSQL);
hljs.registerLanguage("bash", hljsBash);
hljs.registerLanguage("json", hljsJSON);

import Button from "../ui/Button.jsx";
import RichTextEditor from "./RichTextEditor.jsx";
import { MODULE_ICON_KEYS, ModuleIcon } from "../../constants/moduleIcons.jsx";
import { EMAIL_DOMAIN } from "../../constants/region.js";

// ── Helpers ────────────────────────────────────────────────────────────────

let _seq = 0;
const uid = (p) => `${p}-${Date.now().toString(36)}-${_seq++}`;

const FILE_ICONS = {
  pdf: "📕", doc: "📘", docx: "📘", xls: "📗", xlsx: "📗",
  ppt: "📙", pptx: "📙", zip: "🗜", rar: "🗜", txt: "📄",
  csv: "📊", mp3: "🎵", mp4: "🎬", mov: "🎬", default: "📎",
};
const fileIcon = (ext) => FILE_ICONS[(ext || "").toLowerCase()] || FILE_ICONS.default;
const isImageType = (type, ext) => (type || "").startsWith("image/") || ["jpg","jpeg","png","gif","webp","svg","avif"].includes((ext || "").toLowerCase());

const formatSize = (bytes) => {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

const extractYouTubeId = (url) =>
  url?.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]+)/)?.[1] || null;

const extractVimeoId = (url) =>
  url?.match(/vimeo\.com\/(\d+)/)?.[1] || null;

// ── Constants ──────────────────────────────────────────────────────────────

const WIDGETS = [
  { type: "page_link",  label: "Document link", icon: "↗"   },
  { type: "heading",    label: "Heading",        icon: "H"   },
  { type: "text",       label: "Text box",       icon: "¶"   },
  { type: "image",      label: "Image",          icon: "🖼"  },
  { type: "divider",    label: "Divider",        icon: "―"   },
  { type: "table",      label: "Table",          icon: "⊞"   },
  { type: "checklist",  label: "Checklist",      icon: "☑"   },
  { type: "code",       label: "Code",           icon: "</>" },
  { type: "navigation", label: "Navigation",     icon: "⬡"   },
  { type: "attachment", label: "Attachment",     icon: "📎"  },
  { type: "video",      label: "Video",          icon: "▶"   },
  { type: "social",     label: "Social media",   icon: "◎"   },
  { type: "gadget",     label: "Gadget",         icon: "{}"  },
  { type: "form",       label: "Form field",     icon: "⬜"  },
  { type: "calendar",   label: "Calendar",       icon: "📅"  },
  { type: "discussion", label: "Discussion",     icon: "💬"  },
];

const WIDGET_LABELS = Object.fromEntries(WIDGETS.map((w) => [w.type, w.label]));

const LANGUAGES = [
  "plain", "javascript", "typescript", "python", "html", "css",
  "sql", "json", "yaml", "bash", "php", "go", "rust", "java", "csharp", "ruby",
];

const PLATFORMS = [
  { value: "youtube",   label: "YouTube"     },
  { value: "vimeo",     label: "Vimeo"       },
  { value: "twitter",   label: "X / Twitter" },
  { value: "instagram", label: "Instagram"   },
  { value: "linkedin",  label: "LinkedIn"    },
  { value: "facebook",  label: "Facebook"    },
  { value: "tiktok",    label: "TikTok"      },
];

const PLATFORM_LABELS = Object.fromEntries(PLATFORMS.map((p) => [p.value, p.label]));

const FIELD_TYPES = [
  "text", "email", "tel", "number", "date",
  "textarea", "select", "radio", "checkbox",
];

function defaultProps(type) {
  return {
    // page_link: link to an internal KB document, styled like a Papyrs heading-link
    page_link:  { page_id: null, label: "", style: "heading", size: 100, color: "", bg: "" },
    heading:    { text: "Section heading", level: 2, align: "left", color: "", icon: "", underline: false, fontSize: null, dropdown: false, docs: [] },
    text:       { html: "<p>Write something…</p>" },
    image:      { src: "", alt: "", width: null, height: null, align: "center", caption: "", link_url: "", radius: "none" },
    divider:    { style: "solid", thickness: 1, color: "", width: "full" },
    navigation: { links: [], link_style: "default" },
    form:       { title: "", fields: [], submit_label: "Submit", response_email: "" },
    gadget:     { embed: "", height: 400 },
    social:     { platform: "youtube", url: "" },
    attachment: { files: [], layout: "list" },
    checklist:  { title: "", items: [] },
    table:      { headers: ["Column 1", "Column 2"], rows: [["", ""]], striped: false, sticky_header: false, col_widths: [] },
    discussion: {},
    video:      { src: "", caption: "", type: "url", poster: "", loop: false, autoplay: false, start: 0 },
    code:       { code: "", language: "plain" },
    calendar:   { title: "", events: [] },
  }[type] ?? {};
}

const newBlock = (type) => ({ id: uid("b"), type, props: defaultProps(type) });
const newRow   = (block, cols = 1) => ({
  id: uid("r"),
  cols,
  columns: [block ? [block] : [], ...Array.from({ length: cols - 1 }, () => [])],
});
const emptyLayout = () => ({ version: 1, rows: [] });

const cloneRow = (row) => ({
  ...row,
  id: uid("r"),
  columns: row.columns.map((col) =>
    col.map((b) => ({ ...b, id: uid("b"), props: { ...b.props } }))
  ),
});

// ── Context ────────────────────────────────────────────────────────────────

const PBCtx = createContext({ entityType: null, entityId: null, category: null, department: null, claimedDocIds: new Set() });

// ── Main component ─────────────────────────────────────────────────────────
// Props:
//   layout          – current saved layout (null = none, undefined = loading)
//   canEdit         – manager flag
//   onSave          – async (layout) => void
//   entityType/Id   – passed down to DiscussionView
//   category        – module slug, used to scope doc search in PageLinkEditor
//   department      – department value when in a dept drill-down (or null)
//   isEditing       – controlled from CategoryView (shared with doc grid)
//   onEditingChange – callback(bool) when edit mode toggles

export default function PageBuilder({
  layout,
  canEdit,
  onSave,
  entityType,
  entityId,
  category,
  department,
  isEditing,
  onEditingChange,
  draft,
  setDraft,
}) {
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState("");

  const hasContent = (layout?.rows?.length || 0) > 0;

  async function save() {
    setSaving(true);
    setError("");
    try {
      const rows = (draft.rows || []).filter((r) =>
        (r.columns || []).some((c) => c.length > 0)
      );
      await onSave?.({ version: 1, rows, list_items: draft.list_items || [] });
      onEditingChange?.(false);
    } catch (err) {
      setError(err?.response?.data?.detail || "Could not save the page.");
    } finally {
      setSaving(false);
    }
  }

  function cancel() {
    setError("");
    onEditingChange?.(false);
    // CategoryView's useEffect resets pbDraft when pageBuilderEditing → false
  }

  const claimedDocIds = useMemo(() => {
    const ids = new Set();
    for (const row of draft?.rows || []) {
      for (const col of row.columns || []) {
        for (const block of col) {
          if (block.type === "heading" && Array.isArray(block.props?.docs)) {
            for (const d of block.props.docs) ids.add(d.page_id);
          }
        }
      }
    }
    return ids;
  }, [draft]);

  // Render nothing when not editing and there's no content
  if (!isEditing && !hasContent) return null;

  return (
    <PBCtx.Provider value={{ entityType, entityId, category, department, claimedDocIds }}>
      <div className="pb">
        {isEditing ? (
          <PageEditor
            draft={draft}
            setDraft={setDraft}
            onSave={save}
            onCancel={cancel}
            saving={saving}
            error={error}
          />
        ) : (
          <div className="pb__page">
            {buildSections(layout.rows || []).map((g) =>
              g.type === "section"
                ? <DropdownSection key={g.headingRow.id} group={g} />
                : <RowView key={g.row.id} row={g.row} />
            )}
          </div>
        )}
      </div>
    </PBCtx.Provider>
  );
}

// ── View helpers ───────────────────────────────────────────────────────────

// Maps rows to sections or plain rows. Dropdown headings own their docs via
// props.docs — no child-row grouping needed.
function buildSections(rows) {
  return rows.map((row) => {
    const isDropdown = (row.columns || []).flat().some(
      (b) => b.type === "heading" && b.props?.dropdown
    );
    return isDropdown ? { type: "section", headingRow: row } : { type: "row", row };
  });
}

function DropdownSection({ group }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const headingBlock = (group.headingRow.columns || []).flat().find(
    (b) => b.type === "heading"
  );
  const docs = headingBlock?.props?.docs || [];
  const toggle = () => setOpen((o) => !o);
  return (
    <div className={`pb-section${open ? " pb-section--open" : ""}`}>
      <div
        role="button"
        tabIndex={0}
        className="pb-section__header"
        onClick={toggle}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && toggle()}
        aria-expanded={open}
      >
        <span className="pb-section__toggle">▶</span>
        <div className="pb-section__heading">
          <RowView row={group.headingRow} />
        </div>
        {!open && docs.length > 0 && (
          <span className="pb-section__count">{docs.length} item{docs.length !== 1 ? "s" : ""}</span>
        )}
      </div>
      <div className="pb-section__body-wrap">
        <div className="pb-section__body">
          {docs.length === 0 ? (
            <p className="pb-section__empty">No documents added to this section.</p>
          ) : (
            docs.map((doc) => (
              <a
                key={doc.page_id}
                href={`/knowledge/${doc.page_id}`}
                className="pb-page-link pb-page-link--heading pb-section__doc-link"
                style={{ textDecoration: "none", color: "inherit" }}
                onClick={(e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); navigate(`/knowledge/${doc.page_id}`); } }}
              >
                {doc.title || `Document #${doc.page_id}`}
              </a>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// ── View ───────────────────────────────────────────────────────────────────

const ROW_PADDINGS = ["none", "sm", "md", "lg", "xl"];

function RowView({ row }) {
  const hasBg  = Boolean(row.bg);
  const padCls = row.padding && row.padding !== "none" ? ` pb-row--pad-${row.padding}` : "";
  return (
    <div
      className={`pb-row pb-row--cols${row.cols}${hasBg ? " pb-row--bg" : ""}${padCls}`}
      style={hasBg ? { background: row.bg } : undefined}
    >
      {row.columns.map((blocks, ci) => (
        <div className="pb-col" key={ci}>
          {blocks.map((b) => <BlockView key={b.id} block={b} />)}
        </div>
      ))}
    </div>
  );
}

// Intercept clicks on file-attach links so they open through the proxy
// instead of the raw storage URL (which Cloudinary blocks for PDFs/raw files).
function TextBlockView({ html }) {
  const handleClick = (e) => {
    const a = e.target.closest?.("a.file-attach");
    if (!a) return;
    const href = a.getAttribute("href");
    if (!href) return;
    e.preventDefault();
    window.open(proxyFileUrl(href), "_blank", "noopener,noreferrer");
  };
  return (
    <div
      className="pb-text rte__content"
      dangerouslySetInnerHTML={{ __html: html || "" }}
      onClick={handleClick}
    />
  );
}

function BlockView({ block }) {
  const { type, props } = block;
  switch (type) {
    case "page_link":  return <PageLinkView block={block} />;
    case "heading": {
      const p = block.props;
      const Tag = `h${p.level || 2}`;
      const style = {};
      if (p.color) style.color = p.color;
      if (p.align && p.align !== "left") style.textAlign = p.align;
      if (p.fontSize) style.fontSize = `${p.fontSize}px`;
      return (
        <div className={`pb-heading-wrap pb-heading-wrap--${p.align || "left"}`}>
          <Tag className="pb-heading" style={style}>
            {p.icon && (
              <span className="pb-heading__icon">
                {MODULE_ICON_KEYS.includes(p.icon) ? <ModuleIcon icon={p.icon} size={20} /> : p.icon}{" "}
              </span>
            )}
            {p.text}
          </Tag>
          {p.underline && <div className="pb-heading__underline" style={p.color ? { background: p.color } : {}} />}
        </div>
      );
    }
    case "text":
      return <TextBlockView html={props.html} />;
    case "image":
      return props.src ? <ImageView block={block} /> : null;
    case "divider":    return <DividerView block={block} />;
    case "navigation": return <NavigationView block={block} />;
    case "table":      return <TableView block={block} />;
    case "checklist":  return <ChecklistView block={block} />;
    case "code":       return <CodeView block={block} />;
    case "video":      return <VideoView block={block} />;
    case "social":     return <SocialView block={block} />;
    case "gadget":     return <GadgetView block={block} />;
    case "attachment": return <AttachmentView block={block} />;
    case "form":       return <FormView block={block} />;
    case "calendar":   return <CalendarView block={block} />;
    case "discussion": return <DiscussionView />;
    default:           return null;
  }
}

// ── Editor ─────────────────────────────────────────────────────────────────

function PageEditor({ draft, setDraft, onSave, onCancel, saving, error }) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const rows = draft.rows || [];
  const [docDragOver, setDocDragOver] = useState(false);
  const [docInsertIdx, setDocInsertIdx] = useState(null);
  const pageRef = useRef();

  // Compute section roles for visual grouping in edit mode.
  // "header" = heading row with dropdown:true; "child" = row beneath it.
  const sectionRoles = {};
  let inSection = false;
  for (const row of rows) {
    const isHeader = (row.columns || []).flat().some(
      (b) => b.type === "heading" && b.props?.dropdown
    );
    if (isHeader) { inSection = true; sectionRoles[row.id] = "header"; }
    else if (inSection) { sectionRoles[row.id] = "child"; }
  }

  // ── Undo / Redo ────────────────────────────────────────────────────────────
  const undoStack = useRef([]);
  const redoStack = useRef([]);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const setRows = (upd) => {
    setDraft((d) => {
      const prev = d.rows || [];
      const next = typeof upd === "function" ? upd(prev) : upd;
      undoStack.current = [...undoStack.current.slice(-49), prev];
      redoStack.current = [];
      setCanUndo(true);
      setCanRedo(false);
      return { ...d, rows: next };
    });
  };

  const undo = () => {
    const stack = undoStack.current;
    if (!stack.length) return;
    const prev = stack[stack.length - 1];
    undoStack.current = stack.slice(0, -1);
    setDraft((d) => {
      redoStack.current = [...redoStack.current, d.rows || []];
      setCanUndo(undoStack.current.length > 0);
      setCanRedo(true);
      return { ...d, rows: prev };
    });
  };

  const redo = () => {
    const stack = redoStack.current;
    if (!stack.length) return;
    const next = stack[stack.length - 1];
    redoStack.current = stack.slice(0, -1);
    setDraft((d) => {
      undoStack.current = [...undoStack.current, d.rows || []];
      setCanRedo(redoStack.current.length > 0);
      setCanUndo(true);
      return { ...d, rows: next };
    });
  };

  useEffect(() => {
    const onKey = (e) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      if (e.key === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
      if (e.key === "y" || (e.key === "z" && e.shiftKey)) { e.preventDefault(); redo(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-scroll while any native drag is active (doc cards, return-links, list reorder)
  useEffect(() => {
    const ZONE      = 120; // px from viewport edge where scrolling starts
    const MAX_SPEED = 22;  // px per frame at the very edge
    let rafId   = null;
    let cursorY = 0;

    const tick = () => {
      const vh = window.innerHeight;
      if (cursorY < ZONE) {
        window.scrollBy(0, -Math.round(MAX_SPEED * (1 - cursorY / ZONE)));
        rafId = requestAnimationFrame(tick);
      } else if (cursorY > vh - ZONE) {
        window.scrollBy(0, Math.round(MAX_SPEED * (1 - (vh - cursorY) / ZONE)));
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };

    const onMove = (e) => {
      cursorY = e.clientY;
      if (!rafId) rafId = requestAnimationFrame(tick);
    };
    const onStop = () => {
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    };

    document.addEventListener("dragover", onMove);
    document.addEventListener("dragend",  onStop);
    document.addEventListener("drop",     onStop);
    return () => {
      document.removeEventListener("dragover", onMove);
      document.removeEventListener("dragend",  onStop);
      document.removeEventListener("drop",     onStop);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  const addWidget = (type) => setRows((rs) => [...rs, newRow(newBlock(type))]);

  const getInsertIndex = (e) => {
    const container = pageRef.current;
    if (!container) return rows.length;
    const rowEls = Array.from(container.querySelectorAll(".pb-row-edit"));
    if (!rowEls.length) return 0;
    const y = e.clientY;
    for (let i = 0; i < rowEls.length; i++) {
      const rect = rowEls[i].getBoundingClientRect();
      if (y < rect.top + rect.height / 2) return i;
    }
    return rowEls.length;
  };

  const onDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    const aId = String(active.id), oId = String(over.id);
    if (aId.startsWith("r-") && oId.startsWith("r-")) {
      setRows((rs) => {
        const from = rs.findIndex((r) => r.id === aId);
        const to   = rs.findIndex((r) => r.id === oId);
        return from < 0 || to < 0 ? rs : arrayMove(rs, from, to);
      });
    } else {
      setRows((rs) =>
        rs.map((r) => ({
          ...r,
          columns: r.columns.map((col) => {
            const from = col.findIndex((b) => b.id === aId);
            const to   = col.findIndex((b) => b.id === oId);
            return from < 0 || to < 0 ? col : arrayMove(col, from, to);
          }),
        }))
      );
    }
  };

  const handleDocDragOver = (e) => {
    if (!e.dataTransfer.types.includes("application/x-kb-doc")) return;
    e.preventDefault();
    setDocDragOver(true);
    setDocInsertIdx(getInsertIndex(e));
  };

  const handleDocDragLeave = (e) => {
    if (e.relatedTarget && e.currentTarget.contains(e.relatedTarget)) return;
    setDocDragOver(false);
    setDocInsertIdx(null);
  };

  const handleDocDrop = (e) => {
    e.preventDefault();
    setDocDragOver(false);
    const insertAt = docInsertIdx ?? rows.length;
    setDocInsertIdx(null);
    try {
      const doc = JSON.parse(e.dataTransfer.getData("application/x-kb-doc"));
      if (doc?.id) {
        const newR = newRow({ ...newBlock("page_link"), props: { page_id: doc.id, label: doc.title, style: "heading", size: 100, _title: doc.title } });
        setRows((rs) => {
          const next = [...rs];
          next.splice(insertAt, 0, newR);
          return next;
        });
      }
    } catch {}
  };

  return (
    <div
      className={`pb pb--edit${docDragOver ? " pb--doc-dragover" : ""}`}
      onDragOver={handleDocDragOver}
      onDragLeave={handleDocDragLeave}
      onDrop={handleDocDrop}
    >
      {/* Widget palette — always open in edit mode */}
      <div className="pb__palette-wrap pb__palette-wrap--open">
        <div className="pb__palette">
          {WIDGETS.map((w) => (
            <button key={w.type} type="button" className="pb__add" onClick={() => addWidget(w.type)}>
              <span className="pb__add-icon">{w.icon}</span>
              {w.label}
            </button>
          ))}
        </div>
        <div className="pb__palette-actions">
          <button type="button" className="btn btn--ghost pb__undo-btn" onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)">↩</button>
          <button type="button" className="btn btn--ghost pb__undo-btn" onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Y)">↪</button>
          <button type="button" className="btn btn--ghost" onClick={onCancel} disabled={saving}>Cancel</button>
          <Button onClick={onSave} loading={saving}>Save</Button>
        </div>
      </div>
      {error && <p className="login__error" style={{ margin: "0 0 8px" }}>{error}</p>}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={rows.map((r) => r.id)} strategy={verticalListSortingStrategy}>
          <div className="pb__page pb__page--edit" ref={pageRef}>
            {rows.length === 0 && (
              <div className="pb-empty-state">
                <p>Click a widget above to add your first block.</p>
                <p className="pb-empty-state__sub">Or drag a document card from the left panel onto the canvas to add it as a link.</p>
              </div>
            )}
            {docInsertIdx === 0 && <div className="pb__insert-line" />}
            {rows.flatMap((row, idx) => [
              <RowEdit key={row.id} row={row} setRows={setRows} sectionRole={sectionRoles[row.id]} />,
              docInsertIdx === idx + 1 ? <div key={`ins-${idx + 1}`} className="pb__insert-line" /> : null,
            ].filter(Boolean))}
          </div>
        </SortableContext>
      </DndContext>
    </div>
  );
}


function RowEdit({ row, setRows, sectionRole }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: row.id });
  const bgColorRef = useRef();
  const moreRef    = useRef();
  const [collapsed, setCollapsed] = useState(false);
  const [moreOpen,  setMoreOpen]  = useState(false);

  useEffect(() => {
    if (!moreOpen) return;
    const onDown = (e) => {
      if (moreRef.current && !moreRef.current.contains(e.target)) setMoreOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [moreOpen]);
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    ...(row.bg ? { background: row.bg } : {}),
  };

  const updateRow = (patch) =>
    setRows((rs) => rs.map((r) => (r.id === row.id ? { ...r, ...patch } : r)));
  const removeRow  = () => setRows((rs) => rs.filter((r) => r.id !== row.id));
  const duplicateRow = () => setRows((rs) => {
    const idx = rs.findIndex((r) => r.id === row.id);
    if (idx < 0) return rs;
    const copy = cloneRow(row);
    const next = [...rs];
    next.splice(idx + 1, 0, copy);
    return next;
  });

  const setCols = (n) => {
    const cols = Math.min(3, Math.max(1, n));
    let columns = row.columns.slice(0, cols);
    if (row.columns.length > cols) {
      const extra = row.columns.slice(cols).flat();
      columns[cols - 1] = [...columns[cols - 1], ...extra];
    }
    while (columns.length < cols) columns.push([]);
    updateRow({ cols, columns });
  };

  const addBlockToCol = (ci, type) =>
    updateRow({ columns: row.columns.map((col, i) => i === ci ? [...col, newBlock(type)] : col) });
  const addDocToCol = (ci, doc) =>
    updateRow({ columns: row.columns.map((col, i) => i === ci
      ? [...col, { ...newBlock("page_link"), props: { page_id: doc.id, label: doc.title, style: "heading", size: 100, _title: doc.title } }]
      : col) });
  const setColBlocks = (ci, blocks) =>
    updateRow({ columns: row.columns.map((col, i) => i === ci ? blocks : col) });

  // Summary shown when collapsed: count of blocks across all columns
  const blockCount = row.columns.reduce((s, c) => s + c.length, 0);
  const summary = `${row.cols} col${row.cols > 1 ? "s" : ""} · ${blockCount} widget${blockCount !== 1 ? "s" : ""}`;

  return (
    <div
      className={`pb-row-edit${sectionRole ? ` pb-row-edit--${sectionRole}` : ""}`}
      ref={setNodeRef}
      style={style}
    >
      <div className="pb-row-edit__gutter">
        <button className="pb-drag" {...attributes} {...listeners} title="Drag row" aria-label="Drag row">⠿</button>

        <div className="pb-row-edit__more-wrap" ref={moreRef}>
          <button className="pb-row-edit__more" onClick={() => setMoreOpen((v) => !v)} title="Row options">⋯</button>
          {moreOpen && (
            <div className="pb-row-edit__more-pop">
              <div className="pb-row-edit__more-section">
                <span className="pb-row-edit__more-label">Columns</span>
                <div className="pb-row-edit__cols">
                  {[1, 2, 3].map((n) => (
                    <button key={n} type="button"
                      className={`pb-colbtn${row.cols === n ? " pb-colbtn--on" : ""}`}
                      onClick={() => setCols(n)} title={`${n} col${n > 1 ? "s" : ""}`}>{n}</button>
                  ))}
                </div>
              </div>
              <div className="pb-row-edit__more-section">
                <span className="pb-row-edit__more-label">Background</span>
                <div className="pb-row-edit__bg-wrap">
                  <button className="pb-row-edit__bg-swatch"
                    style={{ background: row.bg || "transparent" }}
                    onClick={() => bgColorRef.current?.click()}
                    aria-label="Set row background colour" />
                  <input ref={bgColorRef} type="color" className="pb-row-edit__bg-input"
                    value={row.bg || "#f0f4ff"}
                    onChange={(e) => updateRow({ bg: e.target.value })} />
                  {row.bg && (
                    <button className="pb-row-edit__bg-clear"
                      onClick={() => updateRow({ bg: "" })} title="Clear">clear</button>
                  )}
                </div>
              </div>
              <div className="pb-row-edit__more-section">
                <span className="pb-row-edit__more-label">Padding</span>
                <div className="pb-row-edit__pad">
                  {ROW_PADDINGS.map((p) => (
                    <button key={p} type="button"
                      className={`pb-row-edit__pad-btn${(row.padding || "none") === p ? " pb-row-edit__pad-btn--on" : ""}`}
                      onClick={() => updateRow({ padding: p })} title={`Padding: ${p}`}
                    >{p === "none" ? "—" : p}</button>
                  ))}
                </div>
              </div>
              <div className="pb-row-edit__more-actions">
                <button className="pb-row-edit__more-action"
                  onClick={() => { setCollapsed((c) => !c); setMoreOpen(false); }}>
                  {collapsed ? "▶ Expand" : "▼ Collapse"}
                </button>
                <button className="pb-row-edit__more-action"
                  onClick={() => { duplicateRow(); setMoreOpen(false); }}>
                  ⎘ Duplicate row
                </button>
              </div>
            </div>
          )}
        </div>

        <button className="pb-row-edit__del" onClick={removeRow} title="Delete row" aria-label="Delete row">×</button>
      </div>
      {collapsed ? (
        <button
          className="pb-row-edit__collapsed-summary"
          onClick={() => setCollapsed(false)}
        >{summary}</button>
      ) : (
        <div className={`pb-row pb-row--cols${row.cols}`}>
          {row.columns.map((blocks, ci) => (
            <ColumnEdit key={ci} blocks={blocks}
              onChange={(b) => setColBlocks(ci, b)}
              onAdd={(type) => addBlockToCol(ci, type)}
              onDocDrop={(doc) => addDocToCol(ci, doc)} />
          ))}
        </div>
      )}
    </div>
  );
}

function ColumnEdit({ blocks, onChange, onAdd, onDocDrop }) {
  const [adding, setAdding]       = useState(false);
  const [insertIdx, setInsertIdx] = useState(null); // index to insert between blocks
  const [docOver, setDocOver]     = useState(false);

  const updateBlock = (id, props) =>
    onChange(blocks.map((b) => b.id === id ? { ...b, props: { ...b.props, ...props } } : b));
  const removeBlock = (id) => onChange(blocks.filter((b) => b.id !== id));

  const insertBlock = (idx, type) => {
    const nb = newBlock(type);
    const next = [...blocks];
    next.splice(idx, 0, nb);
    onChange(next);
    setInsertIdx(null);
  };

  const handleDragOver = (e) => {
    if (!e.dataTransfer.types.includes("application/x-kb-doc")) return;
    e.preventDefault();
    e.stopPropagation();
    setDocOver(true);
  };
  const handleDragLeave = (e) => {
    if (e.relatedTarget && e.currentTarget.contains(e.relatedTarget)) return;
    setDocOver(false);
  };
  const handleDrop = (e) => {
    if (!e.dataTransfer.types.includes("application/x-kb-doc")) return;
    e.preventDefault();
    e.stopPropagation();
    setDocOver(false);
    try {
      const doc = JSON.parse(e.dataTransfer.getData("application/x-kb-doc"));
      if (doc?.id) onDocDrop(doc);
    } catch {}
  };

  return (
    <div
      className={`pb-col pb-col--edit${docOver ? " pb-col--doc-over" : ""}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <SortableContext items={blocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
        {blocks.map((b, bi) => (
          <div key={b.id}>
            {bi > 0 && (
              insertIdx === bi ? (
                <div className="pb-col__insert-menu">
                  {WIDGETS.map((w) => (
                    <button key={w.type} type="button" onClick={() => insertBlock(bi, w.type)}>
                      {w.label}
                    </button>
                  ))}
                  <button type="button" className="pb-col__addcancel" onClick={() => setInsertIdx(null)}>Cancel</button>
                </div>
              ) : (
                <button
                  type="button"
                  className="pb-col__insert-trigger"
                  onClick={() => setInsertIdx(bi)}
                  title="Insert widget here"
                >+</button>
              )
            )}
            <BlockEdit block={b}
              onChange={(p) => updateBlock(b.id, p)}
              onRemove={() => removeBlock(b.id)} />
          </div>
        ))}
      </SortableContext>
      {blocks.length === 0 && !docOver && (
        <p className="pb-col__empty-hint">Empty column — add a widget below</p>
      )}
      <div className={`pb-col__add${docOver ? " pb-col__add--doc-over" : ""}`}>
        {adding ? (
          <div className="pb-col__addmenu">
            {WIDGETS.map((w) => (
              <button key={w.type} type="button" onClick={() => { onAdd(w.type); setAdding(false); }}>
                {w.label}
              </button>
            ))}
            <button type="button" className="pb-col__addcancel" onClick={() => setAdding(false)}>Cancel</button>
          </div>
        ) : (
          <button type="button" className="pb-col__addbtn" onClick={() => setAdding(true)}>
            {docOver ? "Drop to add document link" : "+ Add widget"}
          </button>
        )}
      </div>
    </div>
  );
}

function BlockEdit({ block, onChange, onRemove }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: block.id });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };

  return (
    <div className="pb-block-edit" ref={setNodeRef} style={style}>
      <div className="pb-block-edit__head">
        <button className="pb-drag pb-drag--sm" {...attributes} {...listeners}
          title="Drag widget" aria-label="Drag widget">⠿</button>
        <span className="pb-block-edit__type">{WIDGET_LABELS[block.type] || block.type}</span>
        {block.type === "page_link" && block.props?.page_id && (
          <span
            className="pb-block-edit__return-drag"
            draggable
            title="Drag down to return this document to the list"
            onDragStart={(e) => {
              e.dataTransfer.setData(
                "application/x-pb-link",
                JSON.stringify({ page_id: block.props.page_id })
              );
              e.dataTransfer.effectAllowed = "move";
            }}
          >↩</span>
        )}
        <button className="pb-block-edit__del" onClick={onRemove}
          title="Delete widget" aria-label="Delete widget">×</button>
      </div>
      <div className="pb-block-edit__body">
        <WidgetEditor block={block} onChange={onChange} />
      </div>
    </div>
  );
}

function WidgetEditor({ block, onChange }) {
  const { type, props } = block;
  switch (type) {
    case "page_link":  return <PageLinkEditor   props={props} onChange={onChange} />;
    case "heading":    return <HeadingEditor    props={props} onChange={onChange} />;
    case "text":       return <TextEditor       props={props} onChange={onChange} blockId={block.id} />;
    case "image":      return <ImageEditor      props={props} onChange={onChange} />;
    case "divider":    return <DividerEditor    props={props} onChange={onChange} />;
    case "navigation": return <NavigationEditor props={props} onChange={onChange} />;
    case "form":       return <FormEditor       props={props} onChange={onChange} />;
    case "gadget":     return <GadgetEditor     props={props} onChange={onChange} />;
    case "social":     return <SocialEditor     props={props} onChange={onChange} />;
    case "attachment": return <AttachmentEditor props={props} onChange={onChange} />;
    case "checklist":  return <ChecklistEditor  props={props} onChange={onChange} />;
    case "table":      return <TableEditor      props={props} onChange={onChange} />;
    case "discussion": return <p className="pb-block-edit__placeholder">Discussion thread — visible in view mode.</p>;
    case "video":      return <VideoEditor      props={props} onChange={onChange} />;
    case "code":       return <CodeEditor       props={props} onChange={onChange} />;
    case "calendar":   return <CalendarEditor   props={props} onChange={onChange} />;
    default:           return null;
  }
}

// ── Widget editors ─────────────────────────────────────────────────────────

const PAGE_LINK_STYLES = [
  { value: "heading",    label: "Large heading" },
  { value: "subheading", label: "Sub-heading"   },
  { value: "card",       label: "Card"          },
  { value: "inline",     label: "Inline link"   },
];

function PageLinkEditor({ props, onChange }) {
  const { category, department } = useContext(PBCtx);
  const [query,   setQuery]   = useState("");
  const [allDocs, setAllDocs] = useState(null);   // full list for this card
  const [results, setResults] = useState(null);   // filtered by search
  const debounce = useRef();
  const colorRef = useRef();
  const bgRef    = useRef();

  // Load all docs in this card on mount (scoped to category + dept)
  useEffect(() => {
    const params = {};
    if (category)   params.category   = category;
    if (department) params.department = department;
    listPages(params)
      .then((pages) => setAllDocs(pages))
      .catch(() => setAllDocs([]));
  }, [category, department]);

  // Filter by search query
  useEffect(() => {
    if (!query.trim()) { setResults(null); return; }
    clearTimeout(debounce.current);
    debounce.current = setTimeout(() => {
      const q = query.trim().toLowerCase();
      setResults((allDocs || []).filter((p) => p.title.toLowerCase().includes(q)));
    }, 150);
    return () => clearTimeout(debounce.current);
  }, [query, allDocs]);

  const displayList = query.trim() ? results : allDocs;

  const pick = (page) => {
    onChange({ ...props, page_id: page.id, label: props.label || page.title, _title: page.title });
  };

  const clear = () => onChange({ ...props, page_id: null, label: "", _title: undefined });

  const previewBlock = { id: "preview", type: "page_link", props };

  return (
    <div className="pb-w-pagelink">
      {/* ── Document picker ── */}
      {props.page_id ? (
        <div className="pb-w-pagelink__picked">
          <span className="pb-w-pagelink__picked-title">{props._title || `Document #${props.page_id}`}</span>
          <button type="button" className="pb-row-edit__del" onClick={clear} title="Change document">×</button>
        </div>
      ) : (
        <div className="pb-w-pagelink__picker">
          <input
            className="field__input"
            placeholder="Search in this card…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="pb-w-pagelink__list">
            {allDocs === null && (
              <div className="pb-w-pagelink__list-empty">Loading…</div>
            )}
            {allDocs !== null && displayList !== null && displayList.length === 0 && (
              <div className="pb-w-pagelink__list-empty">
                {query.trim() ? "No documents match." : "No documents in this card yet."}
              </div>
            )}
            {(displayList || []).map((p) => (
              <button key={p.id} type="button" className="pb-w-pagelink__result" onClick={() => pick(p)}>
                <span className="pb-w-pagelink__result-title">{p.title}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Live preview (only when a doc is picked) ── */}
      {props.page_id && (
        <div className="pb-w-pagelink__preview">
          <span className="pb-w-pagelink__preview-label">Preview</span>
          <div className="pb-w-pagelink__preview-body">
            <PageLinkView block={previewBlock} />
          </div>
        </div>
      )}

      {/* ── Display style ── */}
      <div className="pb-w-pagelink__style-row">
        {PAGE_LINK_STYLES.map((s) => (
          <button
            key={s.value}
            type="button"
            className={`pb-w-pagelink__style-btn ${(props.style || "heading") === s.value ? "pb-w-pagelink__style-btn--on" : ""}`}
            onClick={() => onChange({ ...props, style: s.value })}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* ── Size slider ── */}
      <div className="pb-w-pagelink__size-row">
        <span className="pb-w-pagelink__size-label">Size</span>
        <input
          type="range"
          className="pb-w-pagelink__size-slider"
          min={20}
          max={300}
          step={1}
          value={props.size ?? 100}
          onChange={(e) => onChange({ ...props, size: Number(e.target.value) })}
        />
        <input
          type="number"
          className="pb-w-pagelink__size-input"
          min={20}
          max={300}
          value={props.size ?? 100}
          onChange={(e) => {
            const v = Math.min(300, Math.max(20, Number(e.target.value) || 20));
            onChange({ ...props, size: v });
          }}
        />
        <span className="pb-w-pagelink__size-pct">%</span>
      </div>

      {/* ── Color scheme ── */}
      <div className="pb-w-pagelink__color-row">
        <span className="pb-w-pagelink__size-label">Colors</span>

        {/* Text color */}
        <div className="pb-w-pagelink__color-wrap" title="Text colour">
          <div
            className="pb-w-pagelink__color-swatch"
            style={{ background: props.color || "var(--blue-700)", border: props.color ? "none" : "1px dashed #999" }}
            onClick={() => colorRef.current?.click()}
          />
          <input
            ref={colorRef}
            type="color"
            className="pb-w-pagelink__color-input"
            value={props.color || "#1d4ed8"}
            onChange={(e) => onChange({ ...props, color: e.target.value })}
          />
          {props.color && (
            <button type="button" className="pb-w-pagelink__color-clear" onClick={() => onChange({ ...props, color: "" })}>×</button>
          )}
          <span className="pb-w-pagelink__color-label">Text</span>
        </div>

        {/* Background color */}
        <div className="pb-w-pagelink__color-wrap" title="Background colour">
          <div
            className="pb-w-pagelink__color-swatch"
            style={{ background: props.bg || "transparent", border: props.bg ? "none" : "1px dashed #999" }}
            onClick={() => bgRef.current?.click()}
          />
          <input
            ref={bgRef}
            type="color"
            className="pb-w-pagelink__color-input"
            value={props.bg || "#eff6ff"}
            onChange={(e) => onChange({ ...props, bg: e.target.value })}
          />
          {props.bg && (
            <button type="button" className="pb-w-pagelink__color-clear" onClick={() => onChange({ ...props, bg: "" })}>×</button>
          )}
          <span className="pb-w-pagelink__color-label">Background</span>
        </div>
      </div>

      {/* ── Custom label ── */}
      <input
        className="field__input"
        value={props.label || ""}
        placeholder="Custom label (leave blank to use document title)"
        onChange={(e) => onChange({ ...props, label: e.target.value })}
      />
    </div>
  );
}

function PageLinkView({ block }) {
  const { page_id, label, style = "heading", _title, size = 100, color = "", bg = "" } = block.props;
  const navigate = useNavigate();
  if (!page_id) return null;
  const text = label || _title || "Untitled document";
  const href = `/knowledge/${page_id}`;
  const go = (e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); navigate(href); } };

  // Build a merged style object: zoom for size, then overlay any custom colors.
  const customStyle = { textDecoration: "none", color: "inherit" };
  if (size !== 100) customStyle.zoom = `${size}%`;
  if (color) customStyle.color = color;
  if (bg) {
    customStyle.background = bg;
    // Add padding + radius when bg is set so the swatch is visible on text-style variants.
    if (style === "heading")    { customStyle.padding = "8px 18px"; customStyle.borderRadius = "8px"; }
    if (style === "subheading") { customStyle.padding = "5px 14px"; customStyle.borderRadius = "6px"; }
    if (style === "inline")     { customStyle.padding = "3px 10px"; customStyle.borderRadius = "4px"; }
  }

  if (style === "heading") return (
    <a href={href} className="pb-page-link pb-page-link--heading" style={customStyle} onClick={go}>{text}</a>
  );
  if (style === "subheading") return (
    <a href={href} className="pb-page-link pb-page-link--subheading" style={customStyle} onClick={go}>{text}</a>
  );
  if (style === "card") return (
    <a href={href} className="pb-page-link pb-page-link--card" style={customStyle} onClick={go}>
      <span className="pb-page-link__card-icon" style={color ? { color } : undefined}>↗</span>
      <span className="pb-page-link__card-text">{text}</span>
    </a>
  );
  // inline
  return (
    <a href={href} className="pb-page-link pb-page-link--inline" style={customStyle} onClick={go}>{text} ↗</a>
  );
}

function DividerView({ block }) {
  const p = block.props || {};
  const style = {
    borderStyle: p.style || "solid",
    borderTopWidth: `${p.thickness || 1}px`,
    borderColor: p.color || "var(--line)",
    width: p.width === "half" ? "50%" : "100%",
    margin: p.width === "half" ? "0 auto" : "0",
  };
  return <hr className="pb-divider" style={style} />;
}

const DIVIDER_STYLES = [
  { value: "solid",  label: "—" },
  { value: "dashed", label: "- -" },
  { value: "dotted", label: "···" },
];

function DividerEditor({ props, onChange }) {
  const colorRef = useRef();
  const up = (patch) => onChange({ ...props, ...patch });
  return (
    <div className="pb-w-divider">
      {/* Style selector */}
      <div className="pb-w-divider__styles">
        {DIVIDER_STYLES.map((s) => (
          <button type="button" key={s.value}
            className={`pb-w-divider__style-btn${(props.style || "solid") === s.value ? " pb-w-divider__style-btn--on" : ""}`}
            onClick={() => up({ style: s.value })}>
            {s.label}
          </button>
        ))}
      </div>

      {/* Thickness 1-4 */}
      <div className="pb-w-divider__thickness">
        <span className="pb-w-divider__label">Thickness</span>
        {[1,2,3,4].map((t) => (
          <button type="button" key={t}
            className={`pb-w-divider__thick-btn${(props.thickness || 1) === t ? " pb-w-divider__thick-btn--on" : ""}`}
            onClick={() => up({ thickness: t })}>
            {t}px
          </button>
        ))}
      </div>

      {/* Width */}
      <div className="pb-w-divider__widths">
        <span className="pb-w-divider__label">Width</span>
        {[["full","Full"],["half","50%"]].map(([v,l]) => (
          <button type="button" key={v}
            className={`pb-w-divider__width-btn${(props.width || "full") === v ? " pb-w-divider__width-btn--on" : ""}`}
            onClick={() => up({ width: v })}>
            {l}
          </button>
        ))}
      </div>

      {/* Color */}
      <div className="pb-w-divider__color-wrap" title="Line colour">
        <span className="pb-w-divider__label">Color</span>
        <div className="pb-w-divider__color-swatch"
          style={{ background: props.color || "var(--line)", border: props.color ? "none" : "1px dashed #999" }}
          onClick={() => colorRef.current?.click()} />
        <input ref={colorRef} type="color" className="pb-w-divider__color-input"
          value={props.color || "#cccccc"}
          onChange={(e) => up({ color: e.target.value })} />
        {props.color && (
          <button className="pb-w-divider__color-clear" onClick={() => up({ color: "" })}>×</button>
        )}
      </div>

      {/* Live preview */}
      <DividerView block={{ props }} />
    </div>
  );
}

const HEADING_ALIGNS = [
  { value: "left",   label: "L" },
  { value: "center", label: "C" },
  { value: "right",  label: "R" },
];

function HeadingEditor({ props, onChange }) {
  const { category, department, claimedDocIds } = useContext(PBCtx);
  const colorRef = useRef();
  const iconPickRef = useRef();
  const [docQuery, setDocQuery] = useState("");
  const [allDocs, setAllDocs] = useState(null);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const up = (patch) => onChange({ ...props, ...patch });

  useEffect(() => {
    if (!iconPickerOpen) return;
    const onDown = (e) => {
      if (iconPickRef.current && !iconPickRef.current.contains(e.target)) setIconPickerOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [iconPickerOpen]);
  const align = props.align || "left";
  const attachedDocs = props.docs || [];

  useEffect(() => {
    if (!props.dropdown) { setAllDocs(null); setDocQuery(""); return; }
    const params = {};
    if (category)   params.category   = category;
    if (department) params.department = department;
    listPages(params).then(setAllDocs).catch(() => setAllDocs([]));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.dropdown, category, department]);

  const addDoc = (page) => {
    if (attachedDocs.some((d) => d.page_id === page.id)) return;
    up({ docs: [...attachedDocs, { page_id: page.id, title: page.title }] });
    setDocQuery("");
  };
  const removeDoc = (page_id) => up({ docs: attachedDocs.filter((d) => d.page_id !== page_id) });

  const q = docQuery.trim().toLowerCase();
  const filteredDocs = (allDocs || []).filter(
    (p) =>
      !attachedDocs.some((d) => d.page_id === p.id) &&
      !claimedDocIds.has(p.id) &&
      (!q || p.title.toLowerCase().includes(q))
  );

  return (
    <div className="pb-w-heading">
      <div className="pb-w-heading__row1">
        <select value={props.level || 2} onChange={(e) => up({ level: Number(e.target.value) })}>
          <option value={1}>H1</option>
          <option value={2}>H2</option>
          <option value={3}>H3</option>
          <option value={4}>H4</option>
        </select>

        {/* Manual font size */}
        <div className="pb-w-heading__size-wrap" title="Custom font size (px)">
          <input
            type="number"
            className="pb-w-heading__size-input"
            value={props.fontSize || ""}
            placeholder="px"
            min={8}
            max={120}
            onChange={(e) => {
              const v = e.target.value;
              up({ fontSize: v === "" ? null : Number(v) });
            }}
          />
        </div>

        {/* Alignment */}
        <div className="pb-w-heading__aligns">
          {HEADING_ALIGNS.map((a) => (
            <button type="button" key={a.value}
              className={`pb-w-heading__align-btn${align === a.value ? " pb-w-heading__align-btn--on" : ""}`}
              title={a.value} onClick={() => up({ align: a.value })}>
              {a.label}
            </button>
          ))}
        </div>

        {/* Color */}
        <div className="pb-w-heading__color-wrap" title="Heading colour">
          <div className="pb-w-heading__color-swatch"
            style={{ background: props.color || "transparent", border: props.color ? "none" : "1px dashed #999" }}
            onClick={() => colorRef.current?.click()} />
          <input ref={colorRef} type="color" className="pb-w-heading__color-input"
            value={props.color || "#1a1a1a"}
            onChange={(e) => up({ color: e.target.value })} />
          {props.color && (
            <button type="button" className="pb-w-heading__color-clear" title="Clear colour" onClick={() => up({ color: "" })}>×</button>
          )}
        </div>

        {/* Underline toggle */}
        <button type="button" className={`pb-w-heading__underline-btn${props.underline ? " pb-w-heading__underline-btn--on" : ""}`}
          title="Decorative line below" onClick={() => up({ underline: !props.underline })}>
          T̲
        </button>
      </div>

      {/* Dropdown section toggle — own row so it's clearly visible */}
      <label className={`pb-w-heading__dropdown-label${props.dropdown ? " pb-w-heading__dropdown-label--on" : ""}`}>
        <input
          type="checkbox"
          checked={!!props.dropdown}
          onChange={(e) => up({ dropdown: e.target.checked })}
        />
        <span>Dropdown section</span>
        <span className="pb-w-heading__dropdown-hint">
          {props.dropdown
            ? "Documents added below will collapse under this heading in view mode"
            : "Check to make this heading collapsible with documents inside"}
        </span>
      </label>

      {/* Doc picker — shown when dropdown is enabled */}
      {props.dropdown && (
        <div className="pb-w-heading__docs">
          <div className="pb-w-heading__docs-title">Documents in this dropdown</div>
          {attachedDocs.length > 0 && (
            <div className="pb-w-heading__docs-list">
              {attachedDocs.map((doc) => (
                <div key={doc.page_id} className="pb-w-heading__doc-chip">
                  <span>{doc.title || `#${doc.page_id}`}</span>
                  <button type="button" className="pb-w-heading__doc-chip-del" onClick={() => removeDoc(doc.page_id)}>×</button>
                </div>
              ))}
            </div>
          )}
          <input
            className="field__input"
            placeholder="Search and add a document…"
            value={docQuery}
            onChange={(e) => setDocQuery(e.target.value)}
          />
          {allDocs === null && <div className="pb-w-heading__docs-hint">Loading…</div>}
          {allDocs !== null && !q && (
            <div className="pb-w-heading__docs-hint">Type to search for a document…</div>
          )}
          {allDocs !== null && q && filteredDocs.length === 0 && (
            <div className="pb-w-heading__docs-hint">No documents match.</div>
          )}
          {q && filteredDocs.length > 0 && (
            <div className="pb-w-heading__docs-results">
              {filteredDocs.slice(0, 20).map((p) => (
                <button key={p.id} type="button" className="pb-w-heading__docs-result" onClick={() => addDoc(p)}>
                  + {p.title}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Icon/emoji prefix + heading text */}
      <div className="pb-w-heading__row2">
        <div className="pb-w-heading__icon-wrap" ref={iconPickRef}>
          <input
            className="field__input pb-w-heading__icon-input"
            value={props.icon || ""}
            placeholder="Emoji…"
            onChange={(e) => up({ icon: e.target.value })}
          />
          <button
            type="button"
            className={`pb-w-heading__icon-pick-btn${iconPickerOpen ? " pb-w-heading__icon-pick-btn--on" : ""}`}
            onClick={() => setIconPickerOpen((v) => !v)}
            title="Choose an icon"
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" />
            </svg>
          </button>
          {iconPickerOpen && (
            <div className="pb-w-heading__icon-picker">
              {MODULE_ICON_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`pb-w-heading__icon-pick-opt${props.icon === key ? " pb-w-heading__icon-pick-opt--on" : ""}`}
                  onClick={() => { up({ icon: key }); setIconPickerOpen(false); }}
                  title={key}
                >
                  <ModuleIcon icon={key} size={17} />
                </button>
              ))}
              {props.icon && (
                <button
                  type="button"
                  className="pb-w-heading__icon-pick-clear"
                  onClick={() => { up({ icon: "" }); setIconPickerOpen(false); }}
                >
                  Clear icon
                </button>
              )}
            </div>
          )}
        </div>
        <input className="field__input" value={props.text || ""} placeholder="Heading text"
          onChange={(e) => up({ text: e.target.value })} style={{ flex: 1 }} />
      </div>

      {/* Live preview */}
      <div className="pb-w-heading__preview">
        <span className="pb-w-heading__preview-label">Preview</span>
        <div className="pb-w-heading__preview-body">
          <BlockView block={{ id: "preview", type: "heading", props }} />
        </div>
      </div>
    </div>
  );
}

function TextEditor({ props, onChange, blockId }) {
  return (
    <RichTextEditor key={blockId} content={props.html || ""} editable
      onChange={(html) => onChange({ ...props, html })} />
  );
}

const IMAGE_ALIGNS = [
  { value: "left",   label: "Left"   },
  { value: "center", label: "Center" },
  { value: "right",  label: "Right"  },
];

function ImageEditor({ props, onChange }) {
  const [uploading, setUploading] = useState(false);
  const fileRef   = useRef(null);
  const previewRef = useRef(null);
  const dragState = useRef(null);

  const onPick = async (e) => {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const { url } = await uploadMedia(file);
      onChange({ ...props, src: url, width: null, height: null });
    } finally { setUploading(false); }
  };

  const startResize = (e) => {
    e.preventDefault();
    const img = previewRef.current;
    if (!img) return;
    const rect = img.getBoundingClientRect();
    const startProps = props;
    dragState.current = { startX: e.clientX, startW: rect.width, startH: rect.height };

    const onMove = (ev) => {
      if (!dragState.current) return;
      const { startX, startW, startH } = dragState.current;
      const dx   = ev.clientX - startX;
      const newW = Math.max(40, Math.round(startW + dx));
      const newH = Math.round(newW * (startH / startW));
      onChange({ ...startProps, width: newW, height: newH });
    };
    const onUp = () => {
      dragState.current = null;
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  };

  const hasDims = props.width || props.height;

  return (
    <div className="pb-w-image">
      {/* Preview + drag-resize handle */}
      {props.src && (
        <div className="pb-w-image__preview-wrap">
          <img
            ref={previewRef}
            src={props.src}
            alt={props.alt || ""}
            className="pb-w-image__preview"
            style={{
              width:  props.width  ? `${props.width}px`  : undefined,
              height: props.height ? `${props.height}px` : undefined,
            }}
          />
          <div
            className="pb-w-image__resize-handle"
            onMouseDown={startResize}
            title="Drag to resize"
          />
        </div>
      )}

      {/* URL + upload */}
      <div className="pb-w-image__controls">
        <input className="field__input" value={props.src || ""} placeholder="Image URL"
          onChange={(e) => onChange({ ...props, src: e.target.value })} />
        <button type="button" className="btn btn--ghost" disabled={uploading}
          onClick={() => fileRef.current?.click()}>{uploading ? "Uploading…" : "Upload"}</button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPick} />
      </div>

      {/* Alt text */}
      <input className="field__input" value={props.alt || ""} placeholder="Alt text (optional)"
        onChange={(e) => onChange({ ...props, alt: e.target.value })} />

      {/* Caption */}
      <input className="field__input" value={props.caption || ""} placeholder="Caption (shown below image)"
        onChange={(e) => onChange({ ...props, caption: e.target.value })} />

      {/* Click-through URL */}
      <input className="field__input" value={props.link_url || ""} placeholder="Link URL (makes image clickable)"
        onChange={(e) => onChange({ ...props, link_url: e.target.value })} />

      {/* Alignment */}
      <div className="pb-w-image__align">
        <span className="pb-w-image__align-label">Align</span>
        {IMAGE_ALIGNS.map((a) => (
          <button key={a.value} type="button"
            className={`pb-w-image__align-btn${(props.align || "center") === a.value ? " pb-w-image__align-btn--on" : ""}`}
            onClick={() => onChange({ ...props, align: a.value })}>
            {a.label}
          </button>
        ))}
      </div>

      {/* Border radius */}
      <div className="pb-w-image__radii">
        <span className="pb-w-image__align-label">Corners</span>
        {[["none","Square"],["sm","Rounded"],["lg","Large"],["circle","Circle"]].map(([v, l]) => (
          <button key={v} type="button"
            className={`pb-w-image__align-btn${(props.radius || "none") === v ? " pb-w-image__align-btn--on" : ""}`}
            onClick={() => onChange({ ...props, radius: v })}>
            {l}
          </button>
        ))}
      </div>

      {/* Manual dimensions */}
      <div className="pb-w-image__dims">
        <span className="pb-w-image__dims-label">Size</span>
        <input type="number" className="field__input pb-w-image__dim-input"
          placeholder="W" min={20}
          value={props.width || ""}
          onChange={(e) => onChange({ ...props, width: e.target.value ? Number(e.target.value) : null })} />
        <span className="pb-w-image__dims-sep">×</span>
        <input type="number" className="field__input pb-w-image__dim-input"
          placeholder="H" min={20}
          value={props.height || ""}
          onChange={(e) => onChange({ ...props, height: e.target.value ? Number(e.target.value) : null })} />
        <span className="pb-w-image__dims-unit">px</span>
        {hasDims && (
          <button type="button" className="btn btn--ghost pb-w-image__dim-reset"
            onClick={() => onChange({ ...props, width: null, height: null })}>Reset</button>
        )}
      </div>
    </div>
  );
}

const RADIUS_MAP = { none: "0", sm: "6px", lg: "16px", circle: "50%" };

function ImageView({ block }) {
  const { src, alt, width, height, align = "center", caption, link_url, radius = "none" } = block.props;
  if (!src) return null;
  const justify = align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center";
  const imgStyle = { borderRadius: RADIUS_MAP[radius] || "0" };
  if (width)  imgStyle.width  = `${width}px`;
  if (height) imgStyle.height = `${height}px`;
  const img = <img className="pb-image" src={src} alt={alt || ""} style={imgStyle} />;
  return (
    <div className="pb-image-wrap" style={{ justifyContent: justify }}>
      <figure className="pb-image-fig">
        {link_url
          ? <a href={link_url} target="_blank" rel="noopener noreferrer">{img}</a>
          : img}
        {caption && <figcaption className="pb-image-caption">{caption}</figcaption>}
      </figure>
    </div>
  );
}

const NAV_STYLES = [
  { value: "default",   label: "Default" },
  { value: "pill",      label: "Pill" },
  { value: "button",    label: "Button" },
  { value: "underline", label: "Underline" },
];

function NavigationEditor({ props, onChange }) {
  const links = props.links || [];
  const linkStyle = props.link_style || "default";
  const setLinks = (l) => onChange({ ...props, links: l });
  const addLink = () => setLinks([...links, { id: uid("l"), label: "", url: "", icon: "", newTab: false }]);
  const upd = (id, patch) => setLinks(links.map((l) => l.id === id ? { ...l, ...patch } : l));
  const del = (id) => setLinks(links.filter((l) => l.id !== id));
  return (
    <div className="pb-w-nav">
      {/* Style picker */}
      <div className="pb-w-nav__styles">
        {NAV_STYLES.map((s) => (
          <button type="button" key={s.value}
            className={`pb-w-nav__style-btn${linkStyle === s.value ? " pb-w-nav__style-btn--on" : ""}`}
            onClick={() => onChange({ ...props, link_style: s.value })}>
            {s.label}
          </button>
        ))}
      </div>

      {links.length === 0 && (
        <p className="pb-w-empty">No links yet — click + Add link to start.</p>
      )}
      {links.map((lnk) => (
        <div key={lnk.id} className="pb-w-nav__row">
          <input className="field__input pb-w-nav__icon-input" value={lnk.icon || ""} placeholder="Icon/emoji"
            onChange={(e) => upd(lnk.id, { icon: e.target.value })} />
          <input className="field__input" value={lnk.label} placeholder="Label"
            onChange={(e) => upd(lnk.id, { label: e.target.value })} />
          <input className="field__input" value={lnk.url} placeholder="URL"
            onChange={(e) => upd(lnk.id, { url: e.target.value })} />
          <label className="pb-w-nav__newtab">
            <input type="checkbox" checked={lnk.newTab} onChange={(e) => upd(lnk.id, { newTab: e.target.checked })} />
            New tab
          </label>
          <button type="button" className="pb-row-edit__del" onClick={() => del(lnk.id)}>×</button>
        </div>
      ))}
      <button type="button" className="btn btn--ghost" onClick={addLink}>+ Add link</button>
    </div>
  );
}

function TableEditor({ props, onChange }) {
  const headers   = props.headers    || ["Column 1"];
  const rows      = props.rows       || [];
  const colWidths = props.col_widths || [];
  const up = (patch) => onChange({ ...props, ...patch });
  const setHeaders   = (h) => up({ headers: h, rows });
  const setRows      = (r) => up({ rows: r });
  const setHeader    = (ci, val) => setHeaders(headers.map((h, i) => i === ci ? val : h));
  const setCell      = (ri, ci, val) => setRows(rows.map((row, r) => r === ri ? row.map((c, i) => i === ci ? val : c) : row));
  const setColWidth  = (ci, val) => {
    const cw = [...colWidths];
    cw[ci] = val ? Number(val) : undefined;
    up({ col_widths: cw });
  };
  const addCol  = () => { if (headers.length >= 8) return; setHeaders([...headers, `Column ${headers.length + 1}`]); setRows(rows.map((r) => [...r, ""])); };
  const remCol  = (ci) => { if (headers.length <= 1) return; setHeaders(headers.filter((_, i) => i !== ci)); setRows(rows.map((r) => r.filter((_, i) => i !== ci))); };
  const addRow  = () => setRows([...rows, Array(headers.length).fill("")]);
  const remRow  = (ri) => setRows(rows.filter((_, i) => i !== ri));
  return (
    <div className="pb-w-table">
      {/* Options bar */}
      <div className="pb-w-table__options">
        <label className="pb-w-table__toggle">
          <input type="checkbox" checked={!!props.striped} onChange={(e) => up({ striped: e.target.checked })} />
          Striped rows
        </label>
        <label className="pb-w-table__toggle">
          <input type="checkbox" checked={!!props.sticky_header} onChange={(e) => up({ sticky_header: e.target.checked })} />
          Sticky header
        </label>
      </div>

      <div className="pb-w-table__scroll">
        <table className="pb-w-table__editor">
          <thead>
            <tr>
              {headers.map((h, ci) => (
                <th key={ci}>
                  <div className="pb-w-table__hcell">
                    <input value={h} placeholder={`Column ${ci + 1}`} onChange={(e) => setHeader(ci, e.target.value)} />
                    {headers.length > 1 && <button type="button" onClick={() => remCol(ci)}>×</button>}
                  </div>
                  <input type="number" className="pb-w-table__width-input" placeholder="px width"
                    value={colWidths[ci] || ""} min={40}
                    onChange={(e) => setColWidth(ci, e.target.value)} />
                </th>
              ))}
              <th>{headers.length < 8 && <button type="button" className="pb-w-table__addcol" onClick={addCol}>+ Col</button>}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={headers.length + 1} className="pb-w-table__empty">
                  No rows yet — click + Add row below.
                </td>
              </tr>
            )}
            {rows.map((row, ri) => (
              <tr key={ri}>
                {row.map((cell, ci) => (
                  <td key={ci}><input value={cell} onChange={(e) => setCell(ri, ci, e.target.value)} /></td>
                ))}
                <td><button type="button" className="pb-row-edit__del" onClick={() => remRow(ri)}>×</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="btn btn--ghost" style={{ marginTop: 8 }} onClick={addRow}>+ Add row</button>
    </div>
  );
}

function ChecklistEditor({ props, onChange }) {
  const items = props.items || [];
  const upd = (patch) => onChange({ ...props, ...patch });
  const addItem = () => upd({ items: [...items, { id: uid("c"), text: "", checked: false }] });
  const updItem = (id, patch) => upd({ items: items.map((it) => it.id === id ? { ...it, ...patch } : it) });
  const delItem = (id) => upd({ items: items.filter((it) => it.id !== id) });
  return (
    <div className="pb-w-checklist">
      <input className="field__input" value={props.title || ""} placeholder="Checklist title (optional)"
        onChange={(e) => upd({ title: e.target.value })} />
      {items.length === 0 && (
        <p className="pb-w-empty">No items yet — click + Add item to start.</p>
      )}
      {items.map((it) => (
        <div key={it.id} className="pb-w-checklist__row">
          <input type="checkbox" checked={it.checked} onChange={(e) => updItem(it.id, { checked: e.target.checked })} />
          <input className="field__input" value={it.text} placeholder="Item text"
            onChange={(e) => updItem(it.id, { text: e.target.value })} />
          <button type="button" className="pb-row-edit__del" onClick={() => delItem(it.id)}>×</button>
        </div>
      ))}
      <button type="button" className="btn btn--ghost" onClick={addItem}>+ Add item</button>
    </div>
  );
}

function CodeEditor({ props, onChange }) {
  return (
    <div className="pb-w-code">
      <select className="pb-w-code__lang" value={props.language || "plain"}
        onChange={(e) => onChange({ ...props, language: e.target.value })}>
        {LANGUAGES.map((l) => <option key={l} value={l}>{l === "plain" ? "Plain text" : l}</option>)}
      </select>
      <textarea className="pb-w-code__input" value={props.code || ""}
        placeholder="Paste or type your code here…" rows={8} spellCheck={false}
        onChange={(e) => onChange({ ...props, code: e.target.value })} />
    </div>
  );
}

function VideoEditor({ props, onChange }) {
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);
  const up = (patch) => onChange({ ...props, ...patch });
  const isYT = Boolean(extractYouTubeId(props.src || ""));
  const isUpload = props.type === "upload";
  const onPick = async (e) => {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    setUploading(true);
    try { const { url } = await uploadMedia(file); onChange({ ...props, src: url, type: "upload" }); }
    finally { setUploading(false); }
  };
  return (
    <div className="pb-w-video">
      <input className="field__input" value={props.src || ""}
        placeholder="YouTube, Vimeo, or direct video URL"
        onChange={(e) => up({ src: e.target.value, type: "url" })} />
      <div className="pb-w-video__or">or</div>
      <button type="button" className="btn btn--ghost" disabled={uploading}
        onClick={() => fileRef.current?.click()}>{uploading ? "Uploading…" : "Upload video"}</button>
      <input ref={fileRef} type="file" accept="video/*" hidden onChange={onPick} />
      <input className="field__input" value={props.caption || ""} placeholder="Caption (optional)"
        onChange={(e) => up({ caption: e.target.value })} />

      {/* Poster image (upload / native video only) */}
      {!isYT && (
        <input className="field__input" value={props.poster || ""} placeholder="Poster / thumbnail image URL"
          onChange={(e) => up({ poster: e.target.value })} />
      )}

      {/* YouTube start time (seconds) */}
      {isYT && (
        <div className="pb-w-video__row">
          <span className="pb-w-video__label">Start at (s)</span>
          <input type="number" className="field__input" style={{ width: 80 }} min={0}
            value={props.start || 0}
            onChange={(e) => up({ start: parseInt(e.target.value) || 0 })} />
        </div>
      )}

      {/* Loop + muted autoplay (applies to native <video>) */}
      {(isUpload || (!isYT && props.src)) && (
        <div className="pb-w-video__toggles">
          <label className="pb-w-video__toggle">
            <input type="checkbox" checked={!!props.loop} onChange={(e) => up({ loop: e.target.checked })} />
            Loop
          </label>
          <label className="pb-w-video__toggle">
            <input type="checkbox" checked={!!props.autoplay} onChange={(e) => up({ autoplay: e.target.checked })} />
            Muted autoplay
          </label>
        </div>
      )}
    </div>
  );
}

function SocialEditor({ props, onChange }) {
  return (
    <div className="pb-w-social">
      <select value={props.platform || "youtube"} onChange={(e) => onChange({ ...props, platform: e.target.value })}>
        {PLATFORMS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
      </select>
      <input className="field__input" value={props.url || ""} placeholder="Paste URL…"
        onChange={(e) => onChange({ ...props, url: e.target.value })} />
    </div>
  );
}

function GadgetEditor({ props, onChange }) {
  return (
    <div className="pb-w-gadget">
      <textarea className="pb-w-gadget__input" value={props.embed || ""}
        placeholder="Paste embed code (iframe from Google Maps, YouTube, etc.)" rows={5}
        onChange={(e) => onChange({ ...props, embed: e.target.value })} />
      <div className="pb-w-gadget__row">
        <span>Height (px):</span>
        <input type="number" className="field__input" style={{ width: 100 }}
          value={props.height || 400} min={100} max={2000}
          onChange={(e) => onChange({ ...props, height: parseInt(e.target.value) || 400 })} />
      </div>
    </div>
  );
}

function SortableAttachmentItem({ f, onDel }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: f.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
    zIndex: isDragging ? 999 : undefined,
  };
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`pb-w-attach__file${isDragging ? " pb-w-attach__file--dragging" : ""}`}
    >
      <button
        type="button"
        className="pb-w-attach__drag"
        {...attributes}
        {...listeners}
        title="Drag to reorder"
        aria-label="Drag to reorder"
      >⠿</button>
      {isImageType(f.type, f.ext) && f.url
        ? <img src={f.url} alt={f.name} className="pb-w-attach__thumb" draggable="false" />
        : <span className="pb-w-attach__icon">{fileIcon(f.ext)}</span>}
      <span className="pb-w-attach__name">{f.name}</span>
      <span className="pb-w-attach__size">{formatSize(f.size)}</span>
      <button type="button" className="pb-row-edit__del" onClick={() => onDel(f.id)}>×</button>
    </div>
  );
}

function AttachmentEditor({ props, onChange }) {
  const files = props.files || [];
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);
  const setFiles = (f) => onChange({ ...props, files: f });
  const del = (id) => setFiles(files.filter((f) => f.id !== id));
  const onPick = async (e) => {
    const picked = Array.from(e.target.files || []); e.target.value = "";
    if (!picked.length) return;
    setUploading(true);
    try {
      const uploaded = await Promise.all(
        picked.map(async (file) => {
          const { url } = await uploadMedia(file);
          return { id: uid("a"), name: file.name, url, size: file.size, ext: file.name.split(".").pop().toUpperCase(), type: file.type };
        })
      );
      setFiles([...files, ...uploaded]);
    } finally { setUploading(false); }
  };
  const layout = props.layout || "list";

  const attachSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );
  const onDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    const oldIdx = files.findIndex((f) => f.id === active.id);
    const newIdx = files.findIndex((f) => f.id === over.id);
    setFiles(arrayMove(files, oldIdx, newIdx));
  };

  return (
    <div className="pb-w-attach">
      <div className="pb-w-attach__options">
        {[["list","☰ List"],["grid","⊞ Grid"]].map(([v, l]) => (
          <button key={v} type="button"
            className={`pb-w-attach__layout-btn${layout === v ? " pb-w-attach__layout-btn--on" : ""}`}
            onClick={() => onChange({ ...props, layout: v })}>
            {l}
          </button>
        ))}
      </div>
      <DndContext sensors={attachSensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={files.map((f) => f.id)} strategy={verticalListSortingStrategy}>
          {files.map((f) => (
            <SortableAttachmentItem key={f.id} f={f} onDel={del} />
          ))}
        </SortableContext>
      </DndContext>
      <button type="button" className="btn btn--ghost" disabled={uploading}
        onClick={() => fileRef.current?.click()}>{uploading ? "Uploading…" : "Attach files"}</button>
      <input ref={fileRef} type="file" multiple hidden onChange={onPick} />
    </div>
  );
}

function FormEditor({ props, onChange }) {
  const fields = props.fields || [];
  const upd = (patch) => onChange({ ...props, ...patch });
  const addField = () => upd({ fields: [...fields, { id: uid("f"), type: "text", label: "", placeholder: "", required: false, options: [] }] });
  const updField = (id, patch) => upd({ fields: fields.map((f) => f.id === id ? { ...f, ...patch } : f) });
  const delField = (id) => upd({ fields: fields.filter((f) => f.id !== id) });
  const addOpt = (fid) => { const f = fields.find((x) => x.id === fid); updField(fid, { options: [...(f?.options || []), ""] }); };
  const updOpt = (fid, idx, val) => { const f = fields.find((x) => x.id === fid); updField(fid, { options: (f?.options || []).map((o, i) => i === idx ? val : o) }); };
  const delOpt = (fid, idx) => { const f = fields.find((x) => x.id === fid); updField(fid, { options: (f?.options || []).filter((_, i) => i !== idx) }); };
  return (
    <div className="pb-w-form">
      <input className="field__input" value={props.title || ""} placeholder="Form title (optional)"
        onChange={(e) => upd({ title: e.target.value })} />
      {fields.length === 0 && (
        <p className="pb-w-empty">No fields yet — click + Add field to start.</p>
      )}
      {fields.map((f) => (
        <div key={f.id} className="pb-w-form__field">
          <div className="pb-w-form__field-row">
            <select value={f.type} onChange={(e) => updField(f.id, { type: e.target.value })}>
              {FIELD_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <input className="field__input" value={f.label} placeholder="Label"
              onChange={(e) => updField(f.id, { label: e.target.value })} />
            {!["checkbox", "radio", "select"].includes(f.type) && (
              <input className="field__input" value={f.placeholder} placeholder="Placeholder"
                onChange={(e) => updField(f.id, { placeholder: e.target.value })} />
            )}
            <label className="pb-w-form__req-label">
              <input type="checkbox" checked={f.required} onChange={(e) => updField(f.id, { required: e.target.checked })} />
              Req.
            </label>
            <button type="button" className="pb-row-edit__del" onClick={() => delField(f.id)}>×</button>
          </div>
          {(f.type === "select" || f.type === "radio") && (
            <div className="pb-w-form__options">
              {(f.options || []).map((opt, idx) => (
                <div key={idx} className="pb-w-form__opt-row">
                  <input className="field__input" value={opt} placeholder={`Option ${idx + 1}`}
                    onChange={(e) => updOpt(f.id, idx, e.target.value)} />
                  <button type="button" className="pb-row-edit__del" onClick={() => delOpt(f.id, idx)}>×</button>
                </div>
              ))}
              <button type="button" className="btn btn--ghost" onClick={() => addOpt(f.id)}>+ Option</button>
            </div>
          )}
        </div>
      ))}
      <div className="pb-w-form__footer">
        <button type="button" className="btn btn--ghost" onClick={addField}>+ Add field</button>
        <input className="field__input" value={props.submit_label || "Submit"} placeholder="Submit button label"
          onChange={(e) => upd({ submit_label: e.target.value })} />
      </div>
      <div className="pb-w-form__email-row">
        <label className="pb-w-form__email-label">Send responses to</label>
        <input
          className="field__input"
          type="email"
          value={props.response_email || ""}
          placeholder={`e.g. manager@${EMAIL_DOMAIN}`}
          onChange={(e) => upd({ response_email: e.target.value })}
        />
        <p className="pb-w-form__email-hint">
          Each submission will be emailed to this address. Leave blank to disable.
        </p>
      </div>
    </div>
  );
}

function CalendarEditor({ props, onChange }) {
  const events = props.events || [];
  const upd = (patch) => onChange({ ...props, ...patch });
  const today = new Date().toISOString().split("T")[0];
  const addEvent = () => upd({ events: [...events, { id: uid("ev"), title: "", date: today, description: "" }] });
  const updEvent = (id, patch) => upd({ events: events.map((e) => e.id === id ? { ...e, ...patch } : e) });
  const delEvent = (id) => upd({ events: events.filter((e) => e.id !== id) });
  return (
    <div className="pb-w-calendar">
      <input className="field__input" value={props.title || ""} placeholder="Calendar title (optional)"
        onChange={(e) => upd({ title: e.target.value })} />
      {events.length === 0 && (
        <p className="pb-w-empty">No events yet — click + Add event to start.</p>
      )}
      {events.map((ev) => (
        <div key={ev.id} className="pb-w-calendar__event-edit">
          <input className="field__input" value={ev.title} placeholder="Event title"
            onChange={(e) => updEvent(ev.id, { title: e.target.value })} />
          <input type="date" className="field__input" value={ev.date}
            onChange={(e) => updEvent(ev.id, { date: e.target.value })} />
          <input className="field__input" value={ev.description} placeholder="Description (optional)"
            onChange={(e) => updEvent(ev.id, { description: e.target.value })} />
          <button type="button" className="pb-row-edit__del" onClick={() => delEvent(ev.id)}>×</button>
        </div>
      ))}
      <button type="button" className="btn btn--ghost" onClick={addEvent}>+ Add event</button>
    </div>
  );
}

// ── Widget views ───────────────────────────────────────────────────────────

function NavigationView({ block }) {
  const { links = [], link_style = "default" } = block.props;
  if (!links.length) return null;
  return (
    <div className={`pb-nav pb-nav--${link_style}`}>
      {links.map((lnk) => (
        <a key={lnk.id} href={lnk.url || "#"} target={lnk.newTab ? "_blank" : undefined}
          rel={lnk.newTab ? "noopener noreferrer" : undefined}
          className={`pb-nav__link pb-nav__link--${link_style}`}>
          {lnk.icon && <span className="pb-nav__icon">{lnk.icon}</span>}
          <span className="pb-nav__label">{lnk.label || lnk.url}</span>
          {lnk.newTab && <span className="pb-nav__ext">↗</span>}
        </a>
      ))}
    </div>
  );
}

function TableView({ block }) {
  const { headers = [], rows = [], striped, sticky_header, col_widths = [] } = block.props;
  if (!headers.length) return null;
  const cls = [
    "pb-table",
    striped ? "pb-table--striped" : "",
    sticky_header ? "pb-table--sticky" : "",
  ].filter(Boolean).join(" ");
  return (
    <div className="pb-table-wrap">
      <table className={cls}>
        <colgroup>
          {headers.map((_, i) => (
            <col key={i} style={col_widths[i] ? { width: `${col_widths[i]}px` } : undefined} />
          ))}
        </colgroup>
        <thead><tr>{headers.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((row, ri) => (<tr key={ri}>{row.map((cell, ci) => <td key={ci}>{cell}</td>)}</tr>))}</tbody>
      </table>
    </div>
  );
}

const CHECKLIST_LS_KEY = (blockId) => `pb_cl_${blockId}`;

function ChecklistView({ block }) {
  const { title, items = [] } = block.props;
  const [checked, setCheckedState] = useState(() => {
    // Prefer persisted state; fall back to the defaults baked into the block's props.
    const defaults = Object.fromEntries(items.map((it) => [it.id, it.checked || false]));
    try {
      const stored = localStorage.getItem(CHECKLIST_LS_KEY(block.id));
      if (stored) return { ...defaults, ...JSON.parse(stored) };
    } catch { /* ignore */ }
    return defaults;
  });

  const toggle = (id) => {
    setCheckedState((c) => {
      const next = { ...c, [id]: !c[id] };
      try { localStorage.setItem(CHECKLIST_LS_KEY(block.id), JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  const doneCount = items.filter((it) => checked[it.id]).length;

  return (
    <div className="pb-checklist">
      <div className="pb-checklist__head">
        {title && <h4 className="pb-checklist__title">{title}</h4>}
        {items.length > 0 && (
          <span className="pb-checklist__progress">{doneCount}/{items.length}</span>
        )}
      </div>
      {items.length > 0 && (
        <div className="pb-checklist__bar">
          <div className="pb-checklist__bar-fill" style={{ width: `${Math.round(doneCount / items.length * 100)}%` }} />
        </div>
      )}
      <ul className="pb-checklist__items">
        {items.map((it) => (
          <li key={it.id} className={`pb-checklist__item${checked[it.id] ? " pb-checklist__item--done" : ""}`}>
            <button type="button" className="pb-checklist__check" onClick={() => toggle(it.id)}>{checked[it.id] ? "✓" : ""}</button>
            <span>{it.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CodeView({ block }) {
  const { code = "", language = "plain" } = block.props;
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  const highlighted = language && language !== "plain" && hljs.getLanguage(language)
    ? hljs.highlight(code, { language }).value
    : null;

  return (
    <div className="pb-code">
      <div className="pb-code__bar">
        {language && language !== "plain" && <span className="pb-code__lang">{language}</span>}
        <button className="pb-code__copy" onClick={copy} title="Copy to clipboard">
          {copied ? "✓ Copied" : "Copy"}
        </button>
      </div>
      <pre className="pb-code__pre">
        {highlighted
          ? <code dangerouslySetInnerHTML={{ __html: highlighted }} />
          : <code>{code}</code>}
      </pre>
    </div>
  );
}

function VideoView({ block }) {
  const { src, caption, poster, loop, autoplay, start = 0 } = block.props;
  if (!src) return null;
  const ytId = extractYouTubeId(src);
  const viId = extractVimeoId(src);

  let ytParams = `?rel=0`;
  if (start > 0) ytParams += `&start=${start}`;

  const embed = ytId ? (
    <iframe className="pb-video__iframe"
      src={`https://www.youtube-nocookie.com/embed/${ytId}${ytParams}`}
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      allowFullScreen title="YouTube video" />
  ) : viId ? (
    <iframe className="pb-video__iframe" src={`https://player.vimeo.com/video/${viId}`}
      allow="autoplay; fullscreen; picture-in-picture" allowFullScreen title="Vimeo video" />
  ) : (
    <video className="pb-video__player" src={src} controls
      poster={poster || undefined}
      loop={loop || undefined}
      muted={autoplay || undefined}
      autoPlay={autoplay || undefined} />
  );
  return (
    <figure className="pb-video">
      <div className="pb-video__wrap">{embed}</div>
      {caption && <figcaption className="pb-video__caption">{caption}</figcaption>}
    </figure>
  );
}

function SocialView({ block }) {
  const { platform, url } = block.props;
  if (!url) return null;
  const ytId = extractYouTubeId(url);
  const viId = extractVimeoId(url);
  if (ytId) return (
    <div className="pb-social pb-social--embed">
      <iframe src={`https://www.youtube-nocookie.com/embed/${ytId}`}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen title="YouTube" className="pb-video__iframe" />
    </div>
  );
  if (viId) return (
    <div className="pb-social pb-social--embed">
      <iframe src={`https://player.vimeo.com/video/${viId}`}
        allow="autoplay; fullscreen; picture-in-picture" allowFullScreen title="Vimeo" className="pb-video__iframe" />
    </div>
  );
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="pb-social-card">
      <span className="pb-social-card__platform">{PLATFORM_LABELS[platform] || platform}</span>
      <span className="pb-social-card__url">{url}</span>
      <span className="pb-social-card__open">↗</span>
    </a>
  );
}

function GadgetView({ block }) {
  const { embed, height } = block.props;
  if (!embed) return null;
  return <div className="pb-gadget" style={{ minHeight: height ? `${height}px` : undefined }} dangerouslySetInnerHTML={{ __html: embed }} />;
}

function AttachmentView({ block }) {
  const { files = [], layout = "list" } = block.props;
  if (!files.length) return null;
  return (
    <div className={`pb-attachments pb-attachments--${layout}`}>
      {files.map((f) => (
        <a key={f.id} href={proxyFileUrl(f.url)} target="_blank" rel="noopener noreferrer" draggable="false"
          className={`file-attach file-attach--${layout}`}>
          {isImageType(f.type, f.ext) && f.url
            ? <img src={f.url} alt={f.name} className="file-attach__img-thumb" draggable="false" />
            : <div className="file-attach__icon">{fileIcon(f.ext)}</div>}
          <div className="file-attach__body">
            <span className="file-attach__name">{f.name}</span>
            {f.size > 0 && <span className="file-attach__size">{formatSize(f.size)}</span>}
          </div>
        </a>
      ))}
    </div>
  );
}

function FormInput({ field, value, onChange }) {
  const { type, label, placeholder, required, options = [] } = field;
  if (type === "textarea") return <textarea className="pb-form__input pb-form__input--textarea" value={value || ""} placeholder={placeholder} required={required} rows={4} onChange={(e) => onChange(e.target.value)} />;
  if (type === "select") return (
    <select className="pb-form__input" value={value || ""} required={required} onChange={(e) => onChange(e.target.value)}>
      <option value="">Select…</option>
      {options.map((o, i) => <option key={i} value={o}>{o}</option>)}
    </select>
  );
  if (type === "radio") return (
    <div className="pb-form__radios">
      {options.map((o, i) => <label key={i} className="pb-form__radio-opt"><input type="radio" name={field.id} value={o} checked={value === o} onChange={() => onChange(o)} />{o}</label>)}
    </div>
  );
  if (type === "checkbox") return <label className="pb-form__checkbox-wrap"><input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} />{label}</label>;
  return <input className="pb-form__input" type={type} value={value || ""} placeholder={placeholder} required={required} onChange={(e) => onChange(e.target.value)} />;
}

function FormView({ block }) {
  const { title, fields = [], submit_label = "Submit", response_email = "" } = block.props;
  const [values,    setValues]    = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  if (submitted) return (
    <div className="pb-form-success">
      <span className="pb-form-success__icon">✓</span>
      <p>Thank you! Your response has been recorded.</p>
      <button className="btn btn--ghost" onClick={() => { setSubmitted(false); setValues({}); setSubmitError(""); }}>Submit another</button>
    </div>
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (response_email) {
      setSubmitting(true);
      setSubmitError("");
      try {
        const responses = fields.map((f) => ({
          label: f.label || f.type,
          value: String(values[f.id] ?? ""),
        }));
        await submitForm({ response_email, form_title: title || "Form submission", responses });
      } catch {
        setSubmitError("Could not send your response. Please try again.");
        setSubmitting(false);
        return;
      }
      setSubmitting(false);
    }
    setSubmitted(true);
  };

  const setValue = (id, val) => setValues((v) => ({ ...v, [id]: val }));

  return (
    <form className="pb-form" onSubmit={handleSubmit}>
      {title && <h3 className="pb-form__title">{title}</h3>}
      {fields.map((f) => (
        <div key={f.id} className="pb-form__field">
          {f.type !== "checkbox" && <label className="pb-form__label">{f.label}{f.required && <span className="pb-form__req">*</span>}</label>}
          <FormInput field={f} value={values[f.id]} onChange={(v) => setValue(f.id, v)} />
        </div>
      ))}
      {submitError && <p className="login__error" style={{ margin: "0 0 8px" }}>{submitError}</p>}
      <button type="submit" className="btn btn--primary" disabled={submitting}>
        {submitting ? "Sending…" : submit_label}
      </button>
    </form>
  );
}

function CalendarView({ block }) {
  const { title, events = [] } = block.props;
  const sorted = [...events].sort((a, b) => new Date(a.date) - new Date(b.date));
  return (
    <div className="pb-calendar">
      {title && <h4 className="pb-calendar__title">{title}</h4>}
      {sorted.length === 0 ? <p className="pb-calendar__empty">No events.</p> : (
        <div className="pb-calendar__events">
          {sorted.map((ev) => (
            <div key={ev.id} className="pb-calendar__event">
              <div className="pb-calendar__date">
                {new Date(ev.date + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
              </div>
              <div className="pb-calendar__info">
                <span className="pb-calendar__name">{ev.title}</span>
                {ev.description && <span className="pb-calendar__desc">{ev.description}</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function DiscussionView() {
  const { entityType, entityId } = useContext(PBCtx);
  const { user } = useAuth();
  const [comments, setComments] = useState(null);
  const [draft,    setDraft]    = useState("");
  const [posting,  setPosting]  = useState(false);
  const isManager = ["admin", "gm", "super_admin"].includes(user?.role);

  useEffect(() => {
    if (!entityType || !entityId) return;
    listComments(entityType, String(entityId)).then(setComments).catch(() => setComments([]));
  }, [entityType, entityId]);

  async function post() {
    const content = draft.trim();
    if (!content || !entityType || !entityId) return;
    setPosting(true);
    try {
      const c = await createComment({ entity_type: entityType, entity_id: String(entityId), content });
      setComments((cs) => [...(cs || []), c]);
      setDraft("");
    } finally { setPosting(false); }
  }

  async function remove(id) {
    await deleteComment(id);
    setComments((cs) => (cs || []).filter((c) => c.id !== id));
  }

  return (
    <div className="pb-discussion">
      <h4 className="pb-discussion__heading">Discussion</h4>
      <div className="pb-discussion__comments">
        {comments === null ? <p className="pb-discussion__empty">Loading…</p>
          : comments.length === 0 ? <p className="pb-discussion__empty">No comments yet.</p>
          : comments.map((c) => (
            <div key={c.id} className="pb-discussion__comment">
              <div className="pb-discussion__meta">
                {c.author_avatar && <img className="pb-discussion__avatar" src={c.author_avatar} alt="" />}
                <span className="pb-discussion__author">{c.author_name}</span>
                <span className="pb-discussion__time">{new Date(c.created_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</span>
                {(c.author_id === user?.id || isManager) && (
                  <button className="pb-discussion__del" onClick={() => remove(c.id)} title="Delete">×</button>
                )}
              </div>
              <p className="pb-discussion__body">{c.content}</p>
            </div>
          ))
        }
      </div>
      <div className="pb-discussion__form">
        <textarea className="pb-discussion__input" value={draft} rows={3}
          placeholder="Add a comment… (Ctrl+Enter to post)"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) post(); }} />
        <Button onClick={post} loading={posting} disabled={!draft.trim()}>Post comment</Button>
      </div>
    </div>
  );
}
