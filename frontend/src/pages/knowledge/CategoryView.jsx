import { useEffect, useMemo, useState } from "react";
import { useFuseSearch } from "../../hooks/useFuseSearch.js";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  DndContext, PointerSensor, KeyboardSensor,
  useSensor, useSensors, closestCenter,
} from "@dnd-kit/core";
import {
  SortableContext, arrayMove, rectSortingStrategy, useSortable,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import { listPages, restorePage } from "../../api/pages.js";
import { getModule, updateModule } from "../../api/modules.js";
import { getDepartment, updateDepartment } from "../../api/departments.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useModules } from "../../context/ModulesContext.jsx";
import { useOnboarding } from "../../onboarding/OnboardingContext.jsx";
import { DEMO_CAT_DOCS } from "../../onboarding/demoData.js";
import DepartmentModal from "../../components/knowledge/DepartmentModal.jsx";
import PageBuilder from "../../components/knowledge/PageBuilder.jsx";
import { ModuleIcon } from "../../constants/moduleIcons.jsx";
import { DEPARTMENTS, departmentLabel } from "../../constants/departments.js";
import { useDocStyle } from "../../hooks/useDocStyle.js";
import StylePicker from "../../components/knowledge/StylePicker.jsx";
import { LOCALE } from "../../constants/region.js";

const DEMO_DOC_HREF = "/knowledge/new?type=building&category=properties&demo=1";
const EMPTY_LAYOUT = { version: 1, rows: [], list_items: [] };

const TYPE_LABELS = { building: "Property", department: "Dept", general: "General", wordpress: "WP" };

function fmtDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(LOCALE, { day: "numeric", month: "short", year: "numeric" });
}

function DocTypeIcon({ type }) {
  if (type === "building") {
    return (
      <svg viewBox="0 0 14 14" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
        <path d="M1 13V5.5L7 1.5l6 4V13H1z" />
        <path d="M4.5 13V9h5v4" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 14 14" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
      <path d="M3 1h5.5L11 3.5V13H3V1z" />
      <path d="M8 1v3h3" />
      <path d="M5 7h4M5 10h3" strokeLinecap="round" />
    </svg>
  );
}

function TableView({ docs, openDoc }) {
  if (!docs.length) return null;
  return (
    <div className="cat-table-wrap">
      <table className="cat-table">
        <thead>
          <tr>
            <th className="cat-table__th cat-table__th--title">Title</th>
            <th className="cat-table__th">Type</th>
            <th className="cat-table__th">Updated</th>
          </tr>
        </thead>
        <tbody>
          {docs.map((p) => (
            <tr key={p.id} className="cat-table__row" onClick={() => openDoc(p)}>
              <td className="cat-table__td cat-table__td--title">
                <span className="cat-table__title">{p.title}</span>
                {p.visibility === "restricted" && <span className="cat-doc__lock" title="Admins & GMs only">🔒</span>}
              </td>
              <td className="cat-table__td">
                <span className={`cat-type-badge cat-type-badge--${p.type}`}>
                  {TYPE_LABELS[p.type] || p.type}
                </span>
              </td>
              <td className="cat-table__td cat-table__td--date">{fmtDate(p.updated_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ColumnView({ docs, selected, onSelect, openDoc }) {
  return (
    <div className="cat-col">
      <div className="cat-col__list">
        {docs.map((p) => (
          <button
            key={p.id}
            className={`cat-col__item${selected?.id === p.id ? " cat-col__item--active" : ""}`}
            onClick={() => onSelect(p)}
          >
            <span className="cat-col__item-title">{p.title}</span>
            {p.visibility === "restricted" && <span className="cat-doc__lock" title="Admins & GMs only">🔒</span>}
          </button>
        ))}
      </div>
      <div className="cat-col__detail">
        {selected ? (
          <>
            <h3 className="cat-col__detail-title">{selected.title}</h3>
            <div className="cat-col__detail-meta">
              <span className={`cat-type-badge cat-type-badge--${selected.type}`}>
                {TYPE_LABELS[selected.type] || selected.type}
              </span>
              {selected.department && (
                <span className="cat-col__detail-dept">{departmentLabel(selected.department)}</span>
              )}
              {selected.suburb && (
                <span className="cat-col__detail-dept">{selected.suburb}</span>
              )}
              {selected.updated_at && (
                <span className="cat-col__detail-date">Updated {fmtDate(selected.updated_at)}</span>
              )}
            </div>
            <div>
              <button className="btn btn--primary" onClick={() => openDoc(selected)}>
                Open document
              </button>
            </div>
          </>
        ) : (
          <div className="cat-col__empty">
            <p>Select a document from the list to preview it here</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Doc-list heading/section helpers ─────────────────────────────────────────
function groupDocListSections(listItems, docsById) {
  const sections = [];
  let cur = { heading: null, docs: [] };
  for (const item of listItems) {
    if (item.type === "heading") {
      sections.push(cur);
      cur = { heading: item, docs: [] };
    } else if (item.type === "doc_ref") {
      const doc = docsById[String(item.doc_id)];
      if (doc) cur.docs.push(doc);
    }
  }
  sections.push(cur);
  return sections.filter((s) => s.heading !== null || s.docs.length > 0);
}

function DocDropdownSection({ heading, docs, openDoc }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`cat-list-section${open ? " cat-list-section--open" : ""}`}>
      <button
        type="button"
        className="cat-list-section__header"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <span className="cat-list-section__toggle">▶</span>
        <span className="cat-list-section__title">{heading.text || "Section"}</span>
        {!open && docs.length > 0 && (
          <span className="cat-list-section__count">
            {docs.length} doc{docs.length !== 1 ? "s" : ""}
          </span>
        )}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: "easeInOut" }}
            style={{ overflow: "hidden" }}
          >
            <div className="cat-docs cat-list-section__body">
              {docs.map((p, i) => (
                <DocButton key={p.id} p={p} onClick={() => openDoc(p)} delay={i * 0.028} />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SortableDocHeading({ item, onTextChange, onToggleDropdown, onDelete }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, ...(isDragging ? { opacity: 0.4, zIndex: 999 } : {}) }}
      className="cat-list-heading"
    >
      <span
        className="cat-doc-sortable__handle"
        {...listeners}
        {...attributes}
        title="Drag to reorder"
        aria-label="Drag to reorder"
      >
        <DragHandleIcon />
      </span>
      <input
        className="cat-list-heading__input"
        value={item.text}
        onChange={(e) => onTextChange(item.id, e.target.value)}
        placeholder="Section heading…"
        onPointerDown={(e) => e.stopPropagation()}
      />
      <button
        className={`cat-list-heading__dropdown${item.dropdown ? " cat-list-heading__dropdown--on" : ""}`}
        title={item.dropdown ? "Dropdown enabled — click to disable" : "Enable dropdown (collapses docs in view)"}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => onToggleDropdown(item.id)}
      >
        <svg viewBox="0 0 16 16" width="11" height="11" fill="currentColor">
          <path d="M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.75.75 0 1 1 1.06-1.06L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0z"/>
        </svg>
        Dropdown
      </button>
      <button
        className="cat-list-heading__del"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => onDelete(item.id)}
        title="Remove heading"
      >×</button>
    </div>
  );
}

const MANAGER_ROLES = ["admin", "gm", "super_admin"];
const isAdmin = (role) => role === "admin" || role === "super_admin";

const TEAM_EXTRA_VIEWABLE = { accounting: ["leadership"] };

function viewableTeams(user) {
  const set = new Set(user?.teams || []);
  for (const t of [...set]) (TEAM_EXTRA_VIEWABLE[t] || []).forEach((x) => set.add(x));
  return set;
}

function group(docs, sub) {
  if (!sub) return [{ key: "", label: null, items: docs }];
  const map = new Map();
  for (const d of docs) {
    const raw = sub === "suburb" ? d.suburb : d.department;
    const key = (raw || "").trim();
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(d);
  }
  const label = (k) =>
    sub === "department" ? (k ? departmentLabel(k) : "Unassigned") : k || "Unsorted";
  return [...map.entries()]
    .sort((a, b) => (a[0] === "") - (b[0] === "") || a[0].localeCompare(b[0]))
    .map(([key, items]) => ({ key, label: label(key), items }));
}

function DocButton({ p, onClick, delay = 0, draggableToBuilder = false }) {
  const handleDragStart = (e) => {
    e.dataTransfer.setData("application/x-kb-doc", JSON.stringify({ id: p.id, title: p.title }));
    e.dataTransfer.effectAllowed = "copy";
  };
  return (
    <motion.a
      href={`/knowledge/${p.id}`}
      className={`cat-doc${draggableToBuilder ? " cat-doc--draggable" : ""}`}
      onClick={(e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); onClick(); } }}
      draggable={draggableToBuilder}
      onDragStart={draggableToBuilder ? handleDragStart : undefined}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.99 }}
      style={{ textDecoration: "none", color: "inherit" }}
    >
      <span className="cat-doc__type-icon" aria-hidden="true"><DocTypeIcon type={p.type} /></span>
      <span className="cat-doc__title">{p.title}</span>
      {p.visibility === "restricted" && (
        <span className="cat-doc__lock" title="Admins & GMs only">🔒</span>
      )}
      <span className="cat-doc__meta">
        <span className={`cat-type-badge cat-type-badge--${p.type}`}>{TYPE_LABELS[p.type] || p.type}</span>
        {(p.suburb || p.department) && (
          <span className="cat-doc__meta-sub">{p.suburb || departmentLabel(p.department)}</span>
        )}
      </span>
    </motion.a>
  );
}

function DragHandleIcon() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true">
      <circle cx="5.5" cy="4"  r="1.3" /><circle cx="10.5" cy="4"  r="1.3" />
      <circle cx="5.5" cy="8"  r="1.3" /><circle cx="10.5" cy="8"  r="1.3" />
      <circle cx="5.5" cy="12" r="1.3" /><circle cx="10.5" cy="12" r="1.3" />
    </svg>
  );
}

function SortableDocRow({ p, onClick, underHeading, itemId }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: itemId });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, ...(isDragging ? { opacity: 0.4, zIndex: 999 } : {}) }}
      className={["cat-doc-row", underHeading ? "cat-doc-row--under-heading" : ""].filter(Boolean).join(" ")}
    >
      <span
        className="cat-doc-sortable__handle"
        {...listeners}
        {...attributes}
        title="Drag to reorder"
        aria-label="Drag to reorder"
      >
        <DragHandleIcon />
      </span>
      <DocButton p={p} onClick={onClick} draggableToBuilder />
    </div>
  );
}

function DeptCard({ label, count, icon, onOpen, delay = 0, canManage, onEdit, hidden, managersOnly, href }) {
  return (
    <motion.a
      href={href}
      className={`kb-card ${managersOnly ? "kb-card--locked" : ""} ${hidden ? "kb-card--hidden" : ""}`}
      initial={{ opacity: 0, y: 18, filter: "blur(5px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{ delay, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -5 }}
      whileTap={{ scale: 0.985 }}
      onClick={(e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); onOpen(); } }}
      style={{ textDecoration: "none", color: "inherit" }}
    >
      <div className="kb-card__top">
        <span className="kb-card__icon"><ModuleIcon icon={icon} size={24} /></span>
        <span className="kb-card__count">{count}</span>
      </div>
      <div className="kb-card__label">
        {label}
        {managersOnly && <span className="kb-card__lock" title="Managers only">🔒</span>}
      </div>
      <div className="kb-card__meta">
        {hidden ? (
          <span className="kb-chip kb-chip--muted">Hidden</span>
        ) : (
          <span className="kb-chip kb-chip--muted">
            {count === 1 ? "1 document" : `${count} documents`}
          </span>
        )}
      </div>
      {canManage && (
        <button
          className="kb-card__edit"
          title="Edit department"
          aria-label={`Edit ${label}`}
          onClick={(e) => { e.stopPropagation(); onEdit(); }}
        >
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9">
            <path d="M4 20h4L18.5 9.5a2 2 0 0 0-2.8-2.8L5 17.2z" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
    </motion.a>
  );
}

export default function CategoryView() {
  const { category, '*': groupSplat } = useParams();
  const groupParam = groupSplat || null;
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  const archiveMode = sp.get("archived") === "1";
  const { user } = useAuth();
  const { bySlug, deptByValue, refreshDepartments, loading: modulesLoading } = useModules();
  const [deptEdit, setDeptEdit] = useState(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const mod = bySlug[category];
  const meta = {
    label: mod?.label || category,
    icon: mod?.icon,
    sub: mod?.grouping || null,
    defaultType: mod?.default_type || "general",
    locked: mod?.staff_access === false,
  };
  const isDeptModule = meta.sub === "department";
  const activeDept = isDeptModule ? groupParam || null : null;
  const showDeptCards = isDeptModule && !activeDept && !archiveMode;

  const isManager = MANAGER_ROLES.includes(user?.role);
  const admin = isAdmin(user?.role);
  const viewable = useMemo(() => viewableTeams(user), [user]);

  const [docs, setDocs] = useState(null);
  const { demoMode } = useOnboarding();

  const [q, setQ] = useState("");
  const searching = q.trim().length > 0;

  // Shared edit mode between the page builder and the doc grid.
  // When true: palette slides open AND doc cards show drag handles.
  const [pageBuilderEditing, setPageBuilderEditing] = useState(false);

  // Draft is lifted here so CategoryView can filter out docs already on the canvas.
  const [pbDraft, setPbDraft] = useState(EMPTY_LAYOUT);
  const [linkDragOver, setLinkDragOver] = useState(false);

  const [docStyle, setDocStyle] = useDocStyle();
  const effectiveStyle = admin ? docStyle : "tiles";
  const [colSelected, setColSelected] = useState(null);

  // Reset edit mode when navigating between categories / departments.
  useEffect(() => {
    setPageBuilderEditing(false);
    setColSelected(null);
  }, [category, activeDept]);

  const listSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const onListDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    setPbDraft((draft) => {
      const items = draft.list_items || [];
      const oldIdx = items.findIndex((i) => i.id === String(active.id));
      const newIdx = items.findIndex((i) => i.id === String(over.id));
      if (oldIdx < 0 || newIdx < 0) return draft;
      return { ...draft, list_items: arrayMove(items, oldIdx, newIdx) };
    });
  };

  useEffect(() => {
    if (demoMode) { setDocs(DEMO_CAT_DOCS); return; }
    setDocs(null);
    setQ("");
    listPages({ category, root_only: true, ...(archiveMode ? { archived: 1 } : {}) })
      .then(setDocs)
      .catch(() => setDocs([]));
  }, [category, demoMode, archiveMode, reloadNonce]);

  const [restoring, setRestoring] = useState({});
  const doRestore = async (p) => {
    setRestoring((r) => ({ ...r, [p.id]: true }));
    try {
      await restorePage(p.id);
      setDocs((ds) => (ds || []).filter((d) => d.id !== p.id));
    } finally {
      setRestoring((r) => ({ ...r, [p.id]: false }));
    }
  };

  const [moduleLayout, setModuleLayout] = useState(undefined);
  const [deptLayout, setDeptLayout] = useState(undefined);

  useEffect(() => {
    if (!mod?.id || archiveMode || demoMode) { setModuleLayout(null); return; }
    setModuleLayout(undefined);
    getModule(mod.id)
      .then((d) => setModuleLayout(d.layout || null))
      .catch(() => setModuleLayout(null));
  }, [mod?.id, archiveMode, demoMode]);

  useEffect(() => {
    if (!activeDept) { setDeptLayout(null); return; }
    setDeptLayout(undefined);
    getDepartment(activeDept)
      .then((d) => setDeptLayout(d.layout || null))
      .catch(() => setDeptLayout(null));
  }, [activeDept]);

  // Keep pbDraft in sync with the saved layout whenever we're not actively editing.
  // This also resets the draft on Cancel (editing → false) and after Save.
  useEffect(() => {
    if (pageBuilderEditing) return;
    const active = activeDept ? deptLayout : moduleLayout;
    if (active === undefined) return; // still loading — don't overwrite
    setPbDraft(active || EMPTY_LAYOUT);
  }, [activeDept, deptLayout, moduleLayout, pageBuilderEditing]);

  const hasLayoutContent = (layout) =>
    (layout?.rows?.length ?? 0) > 0 ||
    (layout?.list_items || []).length > 0;

  const saveModuleLayout = async (layout) => {
    await updateModule(mod.id, { layout });
    setModuleLayout(hasLayoutContent(layout) ? layout : null);
  };

  const saveDeptLayout = async (layout) => {
    await updateDepartment(activeDept, { layout });
    setDeptLayout(hasLayoutContent(layout) ? layout : null);
  };

  const openDoc = (p) => navigate(demoMode ? DEMO_DOC_HREF : `/knowledge/${p.id}`);


  const scopedDocs = useMemo(() => {
    if (!docs) return null;
    // Only block on modules for dept sub-pages: without modules, isDeptModule
    // is false so activeDept would be null, showing all dept docs instead of
    // just the selected one. Non-dept categories (properties etc.) can render
    // immediately — worst case they show ungrouped until modules arrive.
    if (groupParam && modulesLoading) return null;
    if (!activeDept) return docs;
    return docs.filter((d) => (d.department || "") === activeDept);
  }, [docs, activeDept, modulesLoading, groupParam]);

  // IDs of docs currently used as page_link blocks on the canvas draft,
  // or attached to a heading dropdown widget.
  const linkedPageIds = useMemo(() => {
    const ids = new Set();
    for (const row of pbDraft?.rows || []) {
      for (const col of row.columns || []) {
        for (const block of col) {
          if (block.type === "page_link" && block.props?.page_id) {
            ids.add(block.props.page_id);
          }
          if (block.type === "heading" && Array.isArray(block.props?.docs)) {
            for (const d of block.props.docs) ids.add(d.page_id);
          }
        }
      }
    }
    return ids;
  }, [pbDraft]);

  // Docs visible in the list — excludes anything already on the canvas as a link.
  const visibleDocs = useMemo(() => {
    if (!scopedDocs) return null;
    if (!linkedPageIds.size) return scopedDocs;
    return scopedDocs.filter((d) => !linkedPageIds.has(d.id));
  }, [scopedDocs, linkedPageIds]);

  // Fuse index built once per category load; every keystroke is in-memory — no server round-trip.
  const searchResults = useFuseSearch(visibleDocs, q);

  // Remove a page_link from the draft by page_id (drag-back or manual unlink).
  const removePageLink = (page_id) => {
    setPbDraft((d) => {
      const rows = (d.rows || [])
        .map((row) => ({
          ...row,
          columns: row.columns.map((col) =>
            col.filter((b) => !(b.type === "page_link" && b.props?.page_id === page_id))
          ),
        }))
        .filter((row) => row.columns.some((col) => col.length > 0));
      return { ...d, rows };
    });
  };

  // ── List heading management ───────────────────────────────────────────────
  const addListHeading = () => {
    const id = `heading_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setPbDraft((d) => ({
      ...d,
      list_items: [...(d.list_items || []), { type: "heading", id, text: "", dropdown: true }],
    }));
  };

  const updateListHeadingText = (id, text) => {
    setPbDraft((d) => ({
      ...d,
      list_items: (d.list_items || []).map((item) => item.id === id ? { ...item, text } : item),
    }));
  };

  const toggleListHeadingDropdown = (id) => {
    setPbDraft((d) => ({
      ...d,
      list_items: (d.list_items || []).map((item) => item.id === id ? { ...item, dropdown: !item.dropdown } : item),
    }));
  };

  const deleteListHeading = (id) => {
    setPbDraft((d) => ({
      ...d,
      list_items: (d.list_items || []).filter((item) => item.id !== id),
    }));
  };

  // Populate list_items when entering edit mode — add any docs not yet tracked.
  useEffect(() => {
    if (!pageBuilderEditing || !visibleDocs) return;
    setPbDraft((draft) => {
      const existing = draft.list_items || [];
      const docIds = new Set(existing.filter((i) => i.type === "doc_ref").map((i) => String(i.doc_id)));
      const orphans = visibleDocs
        .filter((d) => !docIds.has(String(d.id)))
        .map((d) => ({ type: "doc_ref", id: `doc_${d.id}`, doc_id: d.id }));
      if (!orphans.length) return draft;
      return { ...draft, list_items: [...existing, ...orphans] };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageBuilderEditing]);

  const deptCounts = useMemo(() => {
    const m = {};
    for (const d of docs || []) {
      const k = (d.department || "").trim();
      if (k) m[k] = (m[k] || 0) + 1;
    }
    return m;
  }, [docs]);

  const canOpenDept = (value) => {
    const ov = deptByValue[value];
    if (ov?.hidden) return false;
    if (isManager) return true;
    const count = deptCounts[value] || 0;
    if (ov && ov.staff_access === false) return count > 0;
    if (viewable.has(value) || count > 0) return true;
    const teams = ov?.allowed_teams || [];
    return teams.some((t) => (user?.teams || []).includes(t));
  };

  useEffect(() => {
    if (docs === null) return;
    if (activeDept && !canOpenDept(activeDept)) {
      navigate(`/knowledge/category/${category}`, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDept, docs, category, navigate, isManager, viewable]);

  const groups = useMemo(
    () => (visibleDocs ? group(visibleDocs, activeDept ? null : meta.sub) : []),
    [visibleDocs, meta.sub, activeDept]
  );

  const title = activeDept ? departmentLabel(activeDept) : meta.label;
  const count = activeDept ? scopedDocs?.length : docs?.length;

  const goBack = () => navigate(`/knowledge/category/${category}`);

  const addDoc = () =>
    navigate(
      `/knowledge/new?category=${category}&type=${meta.defaultType || "general"}` +
        (activeDept ? `&department=${activeDept}` : "")
    );

  const canAdd = isManager || !meta.locked;

  // Show the Edit button when: manager, not archive, not dept-tile grid,
  // and not currently searching (edit + search at once is confusing).
  const showEditBtn = isManager && !archiveMode && !showDeptCards && !searching;

  return (
    <div className={`page ${category === "properties" ? "cat--properties" : ""}`}>
      {deptEdit && (
        <DepartmentModal
          dept={deptByValue[deptEdit.value] || { value: deptEdit.value }}
          defaultLabel={deptEdit.defaultLabel}
          defaultIcon={deptEdit.defaultIcon}
          onClose={() => setDeptEdit(null)}
          onSaved={() => {
            setDeptEdit(null);
            refreshDepartments();
            setReloadNonce((n) => n + 1);
          }}
        />
      )}
      <div className="cat-head">
        <div className="cat-head__left">
          {archiveMode && <button className="pe-back" onClick={goBack}>{`← ${meta.label}`}</button>}
          <h2 className="cat-title">
            <span className="cat-title__icon cat-title__icon--svg"><ModuleIcon icon={meta.icon} size={22} /></span>
            {archiveMode ? `${meta.label} · Archive` : title}
            {!activeDept && !archiveMode && meta.locked && <span className="cat-title__lock" title="Admins & GMs only">🔒</span>}
            {count != null && <span className="cat-title__count">{count}</span>}
          </h2>
        </div>
        {!archiveMode && !showDeptCards && (
          <div className="cat-head__actions">
            {showEditBtn && !pageBuilderEditing && (
              <button
                className="btn btn--ghost cat-edit-btn"
                onClick={() => setPageBuilderEditing(true)}
                title="Edit page layout and reorder documents"
              >
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" style={{ marginRight: 5 }}>
                  <path d="M4 20h4L18.5 9.5a2 2 0 0 0-2.8-2.8L5 17.2z" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Edit
              </button>
            )}
            {isManager && (
              <button
                className="btn btn--ghost"
                onClick={() => navigate(`/knowledge/category/${category}?archived=1`)}
                title="View archived documents"
              >
                Archive
              </button>
            )}
            {admin && !pageBuilderEditing && (
              <StylePicker value={docStyle} onChange={setDocStyle} />
            )}
            {canAdd && !pageBuilderEditing && (
              <button className="btn btn--primary" data-tour="cat-add" onClick={addDoc}>+ Add document</button>
            )}
          </div>
        )}
      </div>

      {/* Search bar — right below the heading, before page builder content */}
      {!archiveMode && !showDeptCards && !pageBuilderEditing && !demoMode &&
        visibleDocs && visibleDocs.length > 0 && (
        <div className="list-search__wrap">
          <input
            className="list-search"
            placeholder={`Search in ${title}…`}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {searching && (
            <button className="list-search__clear" onClick={() => setQ("")} aria-label="Clear search">×</button>
          )}
        </div>
      )}

      {/* Page builder — full-width, controlled edit mode shared with doc grid */}
      {!archiveMode && !demoMode && (activeDept ? deptLayout : moduleLayout) !== undefined && (
        <PageBuilder
          layout={activeDept ? deptLayout : moduleLayout}
          canEdit={isManager}
          onSave={activeDept ? saveDeptLayout : saveModuleLayout}
          entityType={activeDept ? "department" : "module"}
          entityId={activeDept || mod?.id}
          category={category}
          department={activeDept || null}
          isEditing={pageBuilderEditing}
          onEditingChange={setPageBuilderEditing}
          draft={pbDraft}
          setDraft={setPbDraft}
        />
      )}

      {/* Archive view */}
      {archiveMode ? (
        docs === null ? (
          <div className="table__empty">Loading…</div>
        ) : docs.length === 0 ? (
          <div className="cat-empty">
            <p>Nothing archived here. Archived documents are hidden from the
              knowledge base and the chatbot, but kept so you can restore them.</p>
          </div>
        ) : (
          <div className="cat-groups">
            {group(docs, meta.sub).map((g) => (
              <section key={g.key || "_all"} className="cat-group">
                {g.label && (
                  <h3 className="cat-group__title">
                    {g.label}
                    <span className="cat-group__count">{g.items.length}</span>
                  </h3>
                )}
                <div className="cat-docs">
                  {g.items.map((p) => (
                    <div key={p.id} className="arch-row">
                      <a
                        href={`/knowledge/${p.id}`}
                        className="cat-doc arch-row__doc"
                        onClick={(e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); navigate(`/knowledge/${p.id}`); } }}
                        style={{ textDecoration: "none", color: "inherit" }}
                      >
                        <span className="cat-doc__title">{p.title}</span>
                        <span className="cat-doc__date">Archived</span>
                      </a>
                      <button
                        className="btn btn--ghost arch-row__restore"
                        disabled={restoring[p.id]}
                        onClick={() => doRestore(p)}
                        title="Restore to the knowledge base"
                      >
                        {restoring[p.id] ? "Restoring…" : "Restore"}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )
      ) : showDeptCards ? (
        docs === null ? (
          <div className="table__empty">Loading…</div>
        ) : (
          <>
            <p className="page-head__sub">Pick a department to see its documents.</p>
            <motion.div className="kb-cards" data-tour="cat-groups" initial="hidden" animate="show">
              {DEPARTMENTS.filter((d) => canOpenDept(d.value)).map((d, i) => {
                const ov = deptByValue[d.value];
                return (
                  <DeptCard
                    key={d.value}
                    label={ov?.label || d.label}
                    icon={ov?.icon || meta.icon}
                    count={deptCounts[d.value] || 0}
                    hidden={Boolean(ov?.hidden)}
                    managersOnly={ov?.staff_access === false}
                    canManage={admin}
                    onEdit={() => setDeptEdit({ value: d.value, defaultLabel: d.label, defaultIcon: meta.icon })}
                    delay={Math.min(i, 12) * 0.045}
                    href={`/knowledge/category/${category}/${d.value}`}
                    onOpen={() => navigate(`/knowledge/category/${category}/${d.value}`)}
                  />
                );
              })}
            </motion.div>
          </>
        )
      ) : (
        <>
          {/* In edit mode: sortable list that is also a drop zone for ↩ return-link drags */}
          {pageBuilderEditing && scopedDocs !== null && (
            <div
              className={`cat-edit-list-zone${linkDragOver ? " cat-edit-list-zone--over" : ""}`}
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes("application/x-pb-link")) return;
                e.preventDefault();
                setLinkDragOver(true);
              }}
              onDragLeave={(e) => {
                if (e.relatedTarget && e.currentTarget.contains(e.relatedTarget)) return;
                setLinkDragOver(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setLinkDragOver(false);
                try {
                  const { page_id } = JSON.parse(e.dataTransfer.getData("application/x-pb-link"));
                  if (page_id) removePageLink(page_id);
                } catch {}
              }}
            >
              <div className="pb__hint pb__hint--drag-hint">
                {linkDragOver ? (
                  "Release to return this document to the list"
                ) : (
                  <>
                    <span className="pb__hint-row">
                      <span className="pb__hint-key">⠿</span>
                      Drag the handle to reorder documents within this list
                    </span>
                    <span className="pb__hint-row">
                      <span className="pb__hint-key">⤒</span>
                      Drag the document card itself onto the canvas above to add it as a link
                    </span>
                    <span className="pb__hint-row">
                      <span className="pb__hint-key">↩</span>
                      Drag a canvas link back here to return it to the list
                    </span>
                  </>
                )}
              </div>
              {(() => {
                const docsById = Object.fromEntries((visibleDocs || []).map((d) => [String(d.id), d]));
                const listItems = pbDraft.list_items || [];
                if (listItems.length === 0 && !(visibleDocs || []).length) {
                  return (
                    <p className="pb__hint" style={{ textAlign: "center", padding: "12px 0" }}>
                      All documents are on the canvas — drag ↩ here to return one.
                    </p>
                  );
                }
                // Track which doc_ref items sit under a heading so we can show a visual cue.
                const underHeadingIds = new Set();
                let inHeading = false;
                for (const item of listItems) {
                  if (item.type === "heading") { inHeading = true; }
                  else if (item.type === "doc_ref" && inHeading) { underHeadingIds.add(item.id); }
                }
                return (
                  <DndContext
                    sensors={listSensors}
                    collisionDetection={closestCenter}
                    onDragEnd={onListDragEnd}
                  >
                    <SortableContext
                      items={listItems.map((i) => i.id)}
                      strategy={rectSortingStrategy}
                    >
                      <div className="cat-docs cat-docs--sortable">
                        {listItems.map((item) => {
                          if (item.type === "heading") {
                            return (
                              <SortableDocHeading
                                key={item.id}
                                item={item}
                                onTextChange={updateListHeadingText}
                                onToggleDropdown={toggleListHeadingDropdown}
                                onDelete={deleteListHeading}
                              />
                            );
                          }
                          const doc = docsById[String(item.doc_id)];
                          if (!doc) return null;
                          return (
                            <SortableDocRow
                              key={item.id}
                              p={doc}
                              itemId={item.id}
                              onClick={() => openDoc(doc)}
                              underHeading={underHeadingIds.has(item.id)}
                            />
                          );
                        })}
                      </div>
                    </SortableContext>
                  </DndContext>
                );
              })()}
            </div>
          )}

          {/* Normal browse view — doc list, only when not in edit mode */}
          {!pageBuilderEditing && (
            <div className={`cat-view cat-view--${effectiveStyle}`}>
              <AnimatePresence mode="wait" initial={false}>
                {scopedDocs === null ? (
                  <div key="loading" className="table__empty">Loading…</div>
                ) : searching ? (
                  <motion.div
                    key="results"
                    className="cat-docs"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {(() => {
                      const filtered = (searchResults || []).filter((p) => !linkedPageIds.has(p.id));
                      return filtered.length === 0 ? (
                        <div className="table__empty">No documents in {title} match "{q.trim()}".</div>
                      ) : (
                        filtered.map((p, i) => (
                          <DocButton key={p.id} p={p} onClick={() => openDoc(p)} delay={Math.min(i, 12) * 0.028} />
                        ))
                      );
                    })()}
                  </motion.div>
                ) : scopedDocs.length === 0 ? (
                  <div key="empty" className="cat-empty">
                    <p>No documents here yet.</p>
                    {canAdd && (
                      <button className="btn btn--primary" onClick={addDoc}>+ Add the first document</button>
                    )}
                  </div>
                ) : visibleDocs.length === 0 ? (
                  <div key="canvas-full" className="cat-empty">
                    <p>All documents in this section appear as links above.</p>
                  </div>
                ) : effectiveStyle === "table" ? (
                  <motion.div key="browse" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
                    <TableView docs={visibleDocs || []} openDoc={openDoc} />
                  </motion.div>
                ) : effectiveStyle === "column" ? (
                  <motion.div key="browse" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
                    <ColumnView docs={visibleDocs || []} selected={colSelected} onSelect={setColSelected} openDoc={openDoc} />
                  </motion.div>
                ) : (
                  <motion.div
                    key="browse"
                    className="cat-groups"
                    data-tour="cat-groups"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    {(() => {
                      const listItems = pbDraft.list_items || [];

                      // No custom ordering saved — fall back to subnet grouping (suburb/department).
                      if (listItems.length === 0) {
                        return groups.map((g, gi) => (
                          <motion.section
                            key={g.key || "_all"}
                            className="cat-group"
                            initial={{ opacity: 0, y: 14 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: gi * 0.07, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                          >
                            {g.label && (
                              <h3 className="cat-group__title">
                                {g.label}
                                <span className="cat-group__count">{g.items.length}</span>
                              </h3>
                            )}
                            <div className="cat-docs">
                              {g.items.map((p, i) => (
                                <DocButton
                                  key={p.id}
                                  p={p}
                                  onClick={() => openDoc(p)}
                                  delay={gi * 0.07 + Math.min(i, 10) * 0.03}
                                />
                              ))}
                            </div>
                          </motion.section>
                        ));
                      }

                      // Headings defined — render sections from list_items.
                      const docsById = Object.fromEntries(
                        (visibleDocs || []).map((d) => [String(d.id), d])
                      );
                      const sections = groupDocListSections(listItems, docsById);
                      const docIdsInLayout = new Set(
                        listItems.filter((i) => i.type === "doc_ref").map((i) => String(i.doc_id))
                      );
                      const orphanDocs = (visibleDocs || []).filter(
                        (d) => !docIdsInLayout.has(String(d.id))
                      );

                      return (
                        <>
                          {sections.map((sec) => {
                            const key = sec.heading ? sec.heading.id : "no-heading";
                            if (sec.heading) {
                              return (
                                <DocDropdownSection
                                  key={key}
                                  heading={sec.heading}
                                  docs={sec.docs}
                                  openDoc={openDoc}
                                />
                              );
                            }
                            return (
                              <div key={key} className="cat-docs">
                                {sec.docs.map((p, i) => (
                                  <DocButton key={p.id} p={p} onClick={() => openDoc(p)} delay={i * 0.028} />
                                ))}
                              </div>
                            );
                          })}
                          {orphanDocs.length > 0 && (
                            <div className="cat-docs">
                              {orphanDocs.map((p, i) => (
                                <DocButton key={p.id} p={p} onClick={() => openDoc(p)} delay={i * 0.028} />
                              ))}
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </>
      )}
    </div>
  );
}
