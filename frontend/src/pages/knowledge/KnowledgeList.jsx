import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  rectSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import { listPages } from "../../api/pages.js";
import { getKBLayout, saveKBLayout } from "../../api/kbLayout.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useModules } from "../../context/ModulesContext.jsx";
import ModuleModal from "../../components/knowledge/ModuleModal.jsx";
import DepartmentModal from "../../components/knowledge/DepartmentModal.jsx";
import ReformatModal from "../../components/knowledge/ReformatModal.jsx";
import PageTypeBadge from "../../components/knowledge/PageTypeBadge.jsx";
import { ModuleIcon } from "../../constants/moduleIcons.jsx";
import { DEPARTMENTS, departmentLabel } from "../../constants/departments.js";
import { NEW_PAGE_TYPES } from "../../constants/categories.js";
import RegionBadge from "../../components/ui/RegionBadge.jsx";
import { accentFor } from "../../constants/accents.js";
import { CATEGORY_META } from "../../constants/categories.js";

const isAdmin = (role) => role === "admin" || role === "super_admin";

// Editor URL for a new document in a module (and optionally a department),
// the same URL CategoryView's "Add" button builds.
const newDocHref = (category, department) =>
  `/knowledge/new?category=${category}&type=${CATEGORY_META[category]?.defaultType || "general"}` +
  (department ? `&department=${department}` : "");
const MANAGER_ROLES = ["admin", "gm", "super_admin"];

const TEAM_EXTRA_VIEWABLE = { accounting: ["leadership"] };
function viewableTeams(user) {
  const set = new Set(user?.teams || []);
  for (const t of [...set]) (TEAM_EXTRA_VIEWABLE[t] || []).forEach((x) => set.add(x));
  return set;
}

// ── Heading style constants ───────────────────────────────────────────────────
const HEADING_COLOR_OPTS = [
  { key: "default", hex: "#9CA3AF" },
  { key: "blue",    hex: "#3B78EC" },
  { key: "green",   hex: "#38A169" },
  { key: "orange",  hex: "#DD6B20" },
  { key: "purple",  hex: "#805AD5" },
  { key: "red",     hex: "#E53E3E" },
];
const HEADING_COLOR_STYLE = {
  default: "var(--text-tertiary)",
  blue: "#3B78EC", green: "#38A169", orange: "#DD6B20", purple: "#805AD5", red: "#E53E3E",
};
const HEADING_SIZE_STYLE = { sm: "0.72rem", md: "0.88rem", lg: "1.1rem" };

const PLACEHOLDER_PREFIX = "__ph__";

// ── View preference presets ───────────────────────────────────────────────────
const VIEW_PREF_CARD_SIZES = [
  { label: "Compact", minWidth: 200 },
  { label: "Normal",  minWidth: 258 },
  { label: "Large",   minWidth: 320 },
];
const VIEW_PREF_FONT_SIZES = [
  { label: "S", size: 15 },
  { label: "M", size: 17 },
  { label: "L", size: 20 },
];

// Groups flat layout array into heading-delimited sections
function groupBySections(items) {
  const sections = [];
  let cur = { heading: null, cards: [] };
  for (const item of items) {
    if (item.type === "heading") {
      sections.push(cur);
      cur = { heading: item, cards: [] };
    } else {
      cur.cards.push(item);
    }
  }
  sections.push(cur);
  return sections.filter((s) => s.heading !== null || s.cards.length > 0);
}

// ── Stagger animation for grid ────────────────────────────────────────────────
const gridStagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.055, delayChildren: 0.04 } },
};
const cardRise = {
  hidden: { opacity: 0, y: 18, filter: "blur(5px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] } },
};

// ── Drag handle icon ──────────────────────────────────────────────────────────
function DragHandleIcon() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" fill="currentColor" aria-hidden="true">
      <circle cx="5.5" cy="4"  r="1.4" /><circle cx="10.5" cy="4"  r="1.4" />
      <circle cx="5.5" cy="8"  r="1.4" /><circle cx="10.5" cy="8"  r="1.4" />
      <circle cx="5.5" cy="12" r="1.4" /><circle cx="10.5" cy="12" r="1.4" />
    </svg>
  );
}

// ── Edit-mode grid card ───────────────────────────────────────────────────────
// Rendered as a mini kb-card so the edit grid matches the view-mode grid.
// The whole card is the drag activator (no separate handle).
function SortableEditCard({ id, icon, label, count, chip }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id });
  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
        ...(isDragging && { zIndex: 999, opacity: 0.82, boxShadow: "0 8px 28px rgba(59,120,236,0.22)", borderColor: "var(--blue-400)" }),
      }}
      className="kb-edit-gcard"
      {...attributes}
      {...listeners}
    >
      <span className="kb-edit-gcard__drag"><DragHandleIcon /></span>
      <div className="kb-edit-gcard__top">
        <span className="kb-edit-gcard__icon"><ModuleIcon icon={icon} size={22} /></span>
        <span className="kb-edit-gcard__count">{count ?? 0}</span>
      </div>
      <div className="kb-edit-gcard__label">{label}</div>
      {chip && <span className="kb-chip kb-chip--muted kb-edit-gcard__chip">{chip}</span>}
    </div>
  );
}

// ── Edit-mode drop target ─────────────────────────────────────────────────────
// useDroppable (not useSortable) — stays out of the SortableContext items list
// so rectSortingStrategy never shifts it and its DOM rect stays accurate for
// pointerWithin collision detection.
function DroppablePlaceholder({ id }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={`kb-edit-placeholder${isOver ? " kb-edit-placeholder--over" : ""}`}
    >
      Drop cards here
    </div>
  );
}

// ── Edit-mode list row: heading ───────────────────────────────────────────────
// listeners are on the handle span only (the row has inputs/buttons that must
// not trigger drag). stopPropagation on interactive children prevents accidental
// drag activation when the user clicks them.
function SortableEditHeading({ item, onTextChange, onDelete, onStyleChange }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id });
  const [dropFlash, setDropFlash] = useState(false);
  const handleDropdownToggle = () => {
    onStyleChange(item.id, "dropdown", !item.dropdown);
    setDropFlash(true);
  };
  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
        ...(isDragging && { zIndex: 999, boxShadow: "0 8px 24px rgba(99,155,255,0.18)", opacity: 0.92 }),
      }}
      className="kb-edit-row kb-edit-row--heading"
    >
      <span
        className="kb-edit-handle"
        {...attributes}
        {...listeners}
        title="Drag to reorder"
      >
        <DragHandleIcon />
      </span>

      <input
        className="kb-heading-input"
        value={item.text}
        onChange={(e) => onTextChange(item.id, e.target.value)}
        placeholder="Section heading…"
        onPointerDown={(e) => e.stopPropagation()}
      />

      <div className="kb-heading-controls" onPointerDown={(e) => e.stopPropagation()}>
        <select
          className="kb-heading-size-select"
          value={item.size || "md"}
          onChange={(e) => onStyleChange(item.id, "size", e.target.value)}
          title="Font size"
        >
          <option value="sm">Small</option>
          <option value="md">Medium</option>
          <option value="lg">Large</option>
        </select>
        <div className="kb-heading-colors">
          {HEADING_COLOR_OPTS.map(({ key, hex }) => (
            <button
              key={key}
              className={`kb-color-dot${(item.color || "default") === key ? " kb-color-dot--active" : ""}`}
              style={{ background: hex }}
              title={key}
              onClick={() => onStyleChange(item.id, "color", key)}
            />
          ))}
        </div>
        <button
          className={`kb-heading-dropdown-toggle${item.dropdown ? " kb-heading-dropdown-toggle--on" : ""}${dropFlash ? " kb-heading-dropdown-toggle--flash" : ""}`}
          title={item.dropdown ? "Click to disable — cards under this heading will stop collapsing" : "Click to enable — cards under this heading will collapse into a dropdown in view mode"}
          onClick={handleDropdownToggle}
          onAnimationEnd={() => setDropFlash(false)}
        >
          <svg
            className="kb-heading-dropdown-toggle__chevron"
            viewBox="0 0 16 16" width="12" height="12" fill="none"
            stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
          >
            <path d="M4 6l4 4 4-4" />
          </svg>
          <span>Dropdown</span>
          {item.dropdown && (
            <span className="kb-heading-dropdown-toggle__dot" />
          )}
        </button>
      </div>

      <button
        className="kb-heading-delete"
        onClick={() => onDelete(item.id)}
        onPointerDown={(e) => e.stopPropagation()}
        title="Remove heading"
      >
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

// "+ Add first document" button shown on empty cards (on hover on desktop).
function AddFirstDoc({ onAdd, label }) {
  return (
    <button
      type="button"
      className="kb-card__add"
      aria-label={`Add the first document to ${label}`}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); onAdd(); }}
    >
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4">
        <path d="M12 5v14M5 12h14" strokeLinecap="round" />
      </svg>
      Add first document
    </button>
  );
}

// ── Module card (view mode) ───────────────────────────────────────────────────
function ModuleCard({ mod, onOpen, onEdit, canManage, onAdd }) {
  const managersOnly = mod.staff_access === false;
  const teams = mod.allowed_teams || [];
  const count = mod.page_count ?? 0;
  const isArchive = mod.slug === "archive";
  const empty = count === 0 && !mod.removed;
  return (
    <motion.a
      href={`/knowledge/category/${mod.slug}`}
      className={`kb-card ${managersOnly ? "kb-card--locked" : ""} ${mod.removed ? "kb-card--hidden" : ""} ${empty ? "kb-card--empty" : ""}`}
      style={{ textDecoration: "none", color: "inherit", "--accent": accentFor(mod.slug) }}
      variants={cardRise}
      whileHover={{ y: -5 }}
      whileTap={{ scale: 0.985 }}
      transition={{ type: "spring", stiffness: 380, damping: 30 }}
      onClick={(e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); onOpen(); } }}
    >
      <div className="kb-card__top">
        <span className="kb-card__icon"><ModuleIcon icon={mod.icon} size={24} /></span>
        <span className="kb-card__count">{count}</span>
      </div>
      <div className="kb-card__label">
        {mod.label}
        {managersOnly && <span className="kb-card__lock" title="Managers only">🔒</span>}
      </div>
      <div className="kb-card__meta">
        {empty && (
          <span className="kb-chip kb-chip--empty">{isArchive ? "Nothing archived" : "No documents yet"}</span>
        )}
        {mod.removed && <span className="kb-chip kb-chip--muted">Removed</span>}
        {mod.hidden && <span className="kb-chip kb-chip--muted">Hidden from search</span>}
        {managersOnly ? (
          <span className="kb-chip">Managers only</span>
        ) : teams.length > 0 ? (
          <span className="kb-chip">{teams.map((t) => departmentLabel(t)).join(", ")}</span>
        ) : (
          <span className="kb-chip kb-chip--muted">All staff</span>
        )}
      </div>
      {empty && !isArchive && onAdd && <AddFirstDoc onAdd={onAdd} label={mod.label} />}
      {canManage && (
        <button
          className="kb-card__edit"
          title="Edit module"
          aria-label={`Edit ${mod.label}`}
          onClick={(e) => { e.stopPropagation(); onEdit(mod); }}
        >
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9">
            <path d="M4 20h4L18.5 9.5a2 2 0 0 0-2.8-2.8L5 17.2z" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
    </motion.a>
  );
}

// ── Department tile (view mode) ───────────────────────────────────────────────
function DeptTile({ label, icon, count, onOpen, canManage, onEdit, hidden, managersOnly, href, accentKey, onAdd }) {
  const empty = count === 0 && !hidden;
  return (
    <motion.a
      href={href}
      className={`kb-card ${managersOnly ? "kb-card--locked" : ""} ${hidden ? "kb-card--hidden" : ""} ${empty ? "kb-card--empty" : ""}`}
      style={{ textDecoration: "none", color: "inherit", "--accent": accentFor(accentKey || label) }}
      variants={cardRise}
      whileHover={{ y: -5 }}
      whileTap={{ scale: 0.985 }}
      transition={{ type: "spring", stiffness: 380, damping: 30 }}
      onClick={(e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); onOpen(); } }}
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
        ) : empty ? (
          <span className="kb-chip kb-chip--empty">No documents yet</span>
        ) : (
          <span className="kb-chip kb-chip--muted">
            {count === 1 ? "1 document" : `${count} documents`}
          </span>
        )}
      </div>
      {empty && onAdd && <AddFirstDoc onAdd={onAdd} label={label} />}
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

// ── Main page ─────────────────────────────────────────────────────────────────
export default function KnowledgeList() {
  const { user } = useAuth();
  const { modules, bySlug, deptByValue, loading, refresh, refreshDepartments } = useModules();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [moduleEdit, setModuleEdit] = useState(null);
  const [deptEdit, setDeptEdit] = useState(null);
  const [reformatOpen, setReformatOpen] = useState(false);
  const [deptCounts, setDeptCounts] = useState({});
  const debounce = useRef();

  const [layoutItems, setLayoutItems] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [draftItems, setDraftItems] = useState([]);
  const [layoutSaving, setLayoutSaving] = useState(false);
  const [dragGen, setDragGen] = useState(0);

  const [collapsedSections, setCollapsedSections] = useState(() => new Set());
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [viewPrefs, setViewPrefs] = useState(() => {
    try { return JSON.parse(localStorage.getItem("kb_view_prefs")) || {}; } catch { return {}; }
  });

  const toggleSection = (id) =>
    setCollapsedSections((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const updateViewPref = (key, val) =>
    setViewPrefs((prev) => {
      const next = { ...prev, [key]: val };
      localStorage.setItem("kb_view_prefs", JSON.stringify(next));
      return next;
    });

  const cardMinWidth = viewPrefs.cardMinWidth || 258;
  const labelFontSize = viewPrefs.labelFontSize || 17;

  const admin = isAdmin(user?.role);
  const isManager = MANAGER_ROLES.includes(user?.role);
  const viewable = useMemo(() => viewableTeams(user), [user]);

  const deptModule = useMemo(() => modules.find((m) => m.grouping === "department"), [modules]);
  const deptSlug = deptModule?.slug;

  useEffect(() => {
    if (!deptSlug) return;
    listPages({ category: deptSlug, root_only: true })
      .then((docs) => {
        const m = {};
        for (const d of docs) {
          const k = (d.department || "").trim();
          if (k) m[k] = (m[k] || 0) + 1;
        }
        setDeptCounts(m);
      })
      .catch(() => setDeptCounts({}));
  }, [deptSlug]);

  useEffect(() => {
    getKBLayout()
      .then((d) => setLayoutItems(d.items || []))
      .catch(() => setLayoutItems([]));
  }, []);

  const deptVisible = useCallback((value) => {
    const ov = deptByValue[value];
    if (ov?.hidden) return false;
    if (isManager) return true;
    const count = deptCounts[value] || 0;
    if (ov && ov.staff_access === false) return count > 0;
    if (viewable.has(value) || count > 0) return true;
    return (ov?.allowed_teams || []).some((t) => (user?.teams || []).includes(t));
  }, [deptByValue, isManager, deptCounts, viewable, user]);

  const searching = q.trim().length > 0;
  useEffect(() => {
    if (!searching) return;
    clearTimeout(debounce.current);
    debounce.current = setTimeout(() => {
      listPages({ q: q.trim(), root_only: true }).then(setResults).catch(() => setResults([]));
    }, 220);
    return () => clearTimeout(debounce.current);
  }, [q, searching]);

  const openCategory = (slug) => navigate(`/knowledge/category/${slug}`);
  const refreshAll = () => { refresh(); refreshDepartments(); };

  // ── Card catalog (for both view + edit rendering) ───────────────────────────
  const cardCatalog = useMemo(() => {
    const catalog = {};
    for (const mod of modules) {
      if (mod.slug === "archive") continue; // archive lives in the nav menu, not the grid
      if (mod.grouping === "department") {
        for (const d of DEPARTMENTS) {
          catalog[`dept:${d.value}`] = { kind: "dept", deptValue: d.value, mod };
        }
      } else {
        catalog[`module:${mod.slug}`] = { kind: "module", mod };
      }
    }
    return catalog;
  }, [modules]);

  // Info needed to render a card in the edit-mode list
  const getCardEditInfo = useCallback((item) => {
    const entry = cardCatalog[`${item.kind}:${item.ref}`];
    if (!entry) return null;
    if (entry.kind === "module") {
      const { mod } = entry;
      const teams = mod.allowed_teams || [];
      return {
        icon: mod.icon,
        label: mod.label,
        count: mod.page_count ?? 0,
        chip: mod.staff_access === false
          ? "Managers only"
          : teams.length > 0
          ? teams.map((t) => departmentLabel(t)).join(", ")
          : "All staff",
      };
    }
    const d = DEPARTMENTS.find((dep) => dep.value === item.ref);
    const ov = deptByValue[item.ref];
    return {
      icon: ov?.icon || entry.mod?.icon,
      label: ov?.label || d?.label || item.ref,
      count: deptCounts[item.ref] || 0,
      chip: "Department",
    };
  }, [cardCatalog, deptByValue, deptCounts]);

  // ── Layout edit helpers ─────────────────────────────────────────────────────
  const buildAllCardItems = useCallback(() => {
    const items = [];
    for (const mod of modules) {
      if (mod.slug === "archive") continue;
      if (mod.grouping === "department" && !mod.removed) {
        for (const d of DEPARTMENTS.filter((d) => deptVisible(d.value))) {
          items.push({ id: crypto.randomUUID(), type: "card", kind: "dept", ref: d.value });
        }
      } else if (!mod.removed) {
        items.push({ id: crypto.randomUUID(), type: "card", kind: "module", ref: mod.slug });
      }
    }
    return items;
  }, [modules, deptVisible]);

  const enterEditMode = useCallback(() => {
    const base = layoutItems && layoutItems.length > 0 ? layoutItems : [];
    const validCards = buildAllCardItems();
    const validKeys = new Set(validCards.map((c) => `${c.kind}:${c.ref}`));
    // Strip stale card refs (hidden/merged depts, removed modules) from the saved layout.
    const filteredBase = base.filter((i) => i.type !== "card" || validKeys.has(`${i.kind}:${i.ref}`));
    const inLayout = new Set(filteredBase.filter((i) => i.type === "card").map((i) => `${i.kind}:${i.ref}`));
    const extras = validCards.filter((c) => !inLayout.has(`${c.kind}:${c.ref}`));
    setDraftItems([
      ...filteredBase.map((i) => ({ ...i, id: i.id || crypto.randomUUID() })),
      ...extras,
    ]);
    setEditMode(true);
  }, [layoutItems, buildAllCardItems]);

  const cancelEdit = () => setEditMode(false);

  const saveLayout = async () => {
    setLayoutSaving(true);
    try {
      const saved = await saveKBLayout(draftItems);
      setLayoutItems(saved.items);
      setEditMode(false);
    } finally {
      setLayoutSaving(false);
    }
  };

  // Appends an empty heading section (cards stay in root section until dragged in)
  const addHeading = () => {
    setDraftItems((prev) => [
      ...prev,
      { id: crypto.randomUUID(), type: "heading", text: "", color: "default", size: "md", dropdown: false },
    ]);
  };

  const updateHeadingText = (id, text) =>
    setDraftItems((prev) => prev.map((i) => (i.id === id ? { ...i, text } : i)));

  const updateHeadingStyle = (id, field, value) =>
    setDraftItems((prev) => prev.map((i) => (i.id === id ? { ...i, [field]: value } : i)));

  const deleteHeading = (id) =>
    setDraftItems((prev) => prev.filter((i) => i.id !== id));

  // ── DnD ────────────────────────────────────────────────────────────────────
  // pointerWithin fires when the drag pointer is physically inside an item's
  // rect — so hovering over a heading row or a droppable placeholder always
  // wins, regardless of which item has the nearest center.
  // Falls back to closestCenter for card-to-card reordering within a section.
  const dragCollision = useCallback(
    (args) => {
      const pw = pointerWithin(args);
      return pw.length > 0 ? pw : closestCenter(args);
    },
    []
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  // Returns the index just past the last card in a section, given the heading's
  // index in `items`. Used to append rather than prepend when dropping on a
  // heading row or placeholder.
  const sectionEndIdx = (items, headingIdx) => {
    let i = headingIdx + 1;
    while (i < items.length && items[i].type !== "heading") i++;
    return i;
  };

  const onDragOver = useCallback(({ active, over }) => {
    if (!over) return;
    const activeId = String(active.id);
    const overId   = String(over.id);
    if (activeId === overId || activeId.startsWith(PLACEHOLDER_PREFIX)) return;

    setDraftItems((prev) => {
      const activeItem = prev.find((i) => i.id === activeId);
      if (!activeItem || activeItem.type !== "card") return prev;

      const sections = groupBySections(prev);

      const getSectionIdx = (id) => {
        for (let i = 0; i < sections.length; i++) {
          const s = sections[i];
          if (s.heading?.id === id) return i;
          if (s.cards.some((c) => c.id === id)) return i;
          if (id === `${PLACEHOLDER_PREFIX}${s.heading?.id}`) return i;
        }
        return -1;
      };

      const activeSec = getSectionIdx(activeId);
      const overSec   = getSectionIdx(overId);

      // Same section — let rectSortingStrategy handle the within-section preview.
      if (activeSec === -1 || overSec === -1 || activeSec === overSec) return prev;

      // Cross-section: move the active card to the over item's section now,
      // so rectSortingStrategy never has to displace cards across boundaries.
      const without = prev.filter((i) => i.id !== activeId);

      let insertIdx;
      if (overId.startsWith(PLACEHOLDER_PREFIX)) {
        // Hovering over an empty-section placeholder → only slot, same as append.
        const headingId = overId.slice(PLACEHOLDER_PREFIX.length);
        const hIdx = without.findIndex((i) => i.id === headingId);
        insertIdx = hIdx === -1 ? without.length : hIdx + 1;
      } else {
        const overItem = without.find((i) => i.id === overId);
        if (overItem?.type === "heading") {
          // Hovering over a heading bar → append to end of that section.
          const hIdx = without.findIndex((i) => i.id === overId);
          insertIdx = hIdx === -1 ? without.length : sectionEndIdx(without, hIdx);
        } else {
          // Hovering over a card in another section → insert at that card's slot.
          const overIdx = without.findIndex((i) => i.id === overId);
          insertIdx = overIdx === -1 ? without.length : overIdx;
        }
      }

      return [...without.slice(0, insertIdx), activeItem, ...without.slice(insertIdx)];
    });
  }, []);

  const onDragEnd = ({ active, over }) => {
    setDragGen((g) => g + 1);
    if (!over || active.id === over.id) return;
    const activeId = String(active.id);
    const overId   = String(over.id);
    // Placeholders can't be dragged
    if (activeId.startsWith(PLACEHOLDER_PREFIX)) return;

    setDraftItems((prev) => {
      const activeItem = prev.find((i) => i.id === activeId);
      if (!activeItem) return prev;

      // Card dropped on a placeholder → append to end of that section
      if (overId.startsWith(PLACEHOLDER_PREFIX)) {
        const headingId = overId.slice(PLACEHOLDER_PREFIX.length);
        const without = prev.filter((i) => i.id !== activeId);
        const hIdx = without.findIndex((i) => i.id === headingId);
        if (hIdx === -1) return prev;
        const endIdx = sectionEndIdx(without, hIdx);
        return [...without.slice(0, endIdx), activeItem, ...without.slice(endIdx)];
      }

      const overItem = prev.find((i) => i.id === overId);
      if (!overItem) return prev;

      // Card dropped on a heading row → append to end of that section
      if (activeItem.type === "card" && overItem.type === "heading") {
        const without = prev.filter((i) => i.id !== activeId);
        const hIdx = without.findIndex((i) => i.id === overId);
        const endIdx = sectionEndIdx(without, hIdx);
        return [...without.slice(0, endIdx), activeItem, ...without.slice(endIdx)];
      }

      // Standard positional reorder
      const oldIdx = prev.findIndex((i) => i.id === activeId);
      const newIdx = prev.findIndex((i) => i.id === overId);
      if (oldIdx === -1 || newIdx === -1) return prev;
      return arrayMove(prev, oldIdx, newIdx);
    });
  };

  // Cards in the catalog not referenced by the current layout (appear at bottom)
  const referencedSet = useMemo(() => {
    const items = editMode ? draftItems : (layoutItems || []);
    return new Set(items.filter((i) => i.type === "card").map((i) => `${i.kind}:${i.ref}`));
  }, [layoutItems, draftItems, editMode]);

  // ── Render a card for view mode ─────────────────────────────────────────────
  const renderViewCard = useCallback((item) => {
    const entry = cardCatalog[`${item.kind}:${item.ref}`];
    if (!entry) return null;
    if (entry.kind === "module") {
      const { mod } = entry;
      return (
        <ModuleCard
          key={item.id || `module:${mod.slug}`}
          mod={mod}
          canManage={admin}
          onOpen={() => openCategory(mod.slug)}
          onEdit={setModuleEdit}
          onAdd={() => navigate(newDocHref(mod.slug))}
        />
      );
    }
    const d = DEPARTMENTS.find((dep) => dep.value === item.ref);
    if (!d || !deptVisible(item.ref)) return null;
    const ov = deptByValue[item.ref];
    return (
      <DeptTile
        key={item.id || `dept:${item.ref}`}
        label={ov?.label || d.label}
        icon={ov?.icon || deptModule?.icon}
        count={deptCounts[item.ref] || 0}
        hidden={Boolean(ov?.hidden)}
        managersOnly={ov?.staff_access === false}
        canManage={admin}
        onEdit={() => setDeptEdit({ value: item.ref, defaultLabel: d.label, defaultIcon: deptModule?.icon })}
        href={`/knowledge/category/${deptModule?.slug}/${item.ref}`}
        onOpen={() => navigate(`/knowledge/category/${deptModule?.slug}/${item.ref}`)}
        accentKey={item.ref}
        onAdd={() => navigate(newDocHref(deptModule?.slug, item.ref))}
      />
    );
  }, [cardCatalog, admin, deptVisible, deptByValue, deptCounts, deptModule, navigate]);

  // ── Flat grid (no layout saved) ─────────────────────────────────────────────
  const flatGrid = (
    <motion.div key="cards" className="kb-cards" style={{ "--kb-card-min": `${cardMinWidth}px`, "--kb-label-size": `${labelFontSize}px` }} data-tour="kb-cards" variants={gridStagger} initial="hidden" animate="show">
      {modules.flatMap((mod) =>
        mod.slug === "archive" ? [] :
        mod.grouping === "department" && !mod.removed
          ? DEPARTMENTS
              .filter((d) => deptVisible(d.value))
              .sort((a, b) => {
                const la = (deptByValue[a.value]?.label || a.label).toLowerCase();
                const lb = (deptByValue[b.value]?.label || b.label).toLowerCase();
                return la.localeCompare(lb);
              })
              .map((d) => {
                const ov = deptByValue[d.value];
                return (
                  <DeptTile
                    key={`${mod.slug}:${d.value}`}
                    label={ov?.label || d.label}
                    icon={ov?.icon || mod.icon}
                    count={deptCounts[d.value] || 0}
                    hidden={Boolean(ov?.hidden)}
                    managersOnly={ov?.staff_access === false}
                    canManage={admin}
                    onEdit={() => setDeptEdit({ value: d.value, defaultLabel: d.label, defaultIcon: mod.icon })}
                    href={`/knowledge/category/${mod.slug}/${d.value}`}
                    onOpen={() => navigate(`/knowledge/category/${mod.slug}/${d.value}`)}
                    accentKey={d.value}
                    onAdd={() => navigate(newDocHref(mod.slug, d.value))}
                  />
                );
              })
          : [<ModuleCard key={mod.slug} mod={mod} canManage={admin} onOpen={() => openCategory(mod.slug)} onEdit={setModuleEdit} onAdd={() => navigate(newDocHref(mod.slug))} />]
      )}
    </motion.div>
  );

  const hasLayout = layoutItems !== null && layoutItems.length > 0;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="title-with-region">
            <h2 className="page-head__title">Knowledge base</h2>
            <RegionBadge />
          </div>
          <p className="page-head__sub">
            {editMode
              ? "Drag to reorder. Add headings to group your cards."
              : "Pick a module, or search across everything."}
          </p>
        </div>
        <div className="kb-head-actions" data-tour="kb-actions" data-mode={editMode ? "edit" : "view"}>
          {editMode ? (
            <>
              <button className="btn btn--ghost" onClick={addHeading}>+ Add heading</button>
              <button className="btn btn--ghost" onClick={cancelEdit} disabled={layoutSaving}>Cancel</button>
              <button className="btn btn--primary" onClick={saveLayout} disabled={layoutSaving}>
                {layoutSaving ? "Saving…" : "Save layout"}
              </button>
            </>
          ) : (
            <>
              {admin && <button className="btn btn--ghost" onClick={enterEditMode}>Edit layout</button>}
              <div className="kb-customize">
                <button
                  className="btn btn--ghost"
                  onClick={() => setCustomizeOpen((v) => !v)}
                  title="Customize grid appearance"
                >
                  Customize
                </button>
                {customizeOpen && (
                  <>
                    <div className="kb-customize__backdrop" onClick={() => setCustomizeOpen(false)} />
                    <div className="kb-customize__pop">
                      <div className="kb-customize__row">
                        <span className="kb-customize__label">Card size</span>
                        <div className="kb-customize__opts">
                          {VIEW_PREF_CARD_SIZES.map(({ label, minWidth }) => (
                            <button
                              key={label}
                              className={`kb-customize__opt${cardMinWidth === minWidth ? " kb-customize__opt--on" : ""}`}
                              onClick={() => updateViewPref("cardMinWidth", minWidth)}
                            >{label}</button>
                          ))}
                        </div>
                      </div>
                      <div className="kb-customize__row">
                        <span className="kb-customize__label">Label size</span>
                        <div className="kb-customize__opts">
                          {VIEW_PREF_FONT_SIZES.map(({ label, size }) => (
                            <button
                              key={label}
                              className={`kb-customize__opt${labelFontSize === size ? " kb-customize__opt--on" : ""}`}
                              onClick={() => updateViewPref("labelFontSize", size)}
                            >{label}</button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
              {admin && (
                <button className="btn btn--ghost" data-tour="kb-add-module" onClick={() => setModuleEdit({})}>
                  + Add module
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {moduleEdit !== null && (
        <ModuleModal module={moduleEdit.id ? moduleEdit : null} onClose={() => setModuleEdit(null)} onSaved={() => { setModuleEdit(null); refreshAll(); }} />
      )}
      {deptEdit && (
        <DepartmentModal
          dept={deptByValue[deptEdit.value] || { value: deptEdit.value }}
          defaultLabel={deptEdit.defaultLabel}
          defaultIcon={deptEdit.defaultIcon}
          onClose={() => setDeptEdit(null)}
          onSaved={() => { setDeptEdit(null); refreshAll(); }}
        />
      )}
      {reformatOpen && <ReformatModal onClose={() => setReformatOpen(false)} />}

      <div className="kb-controls kb-controls--top" data-tour="kb-search">
        <input
          className="kb-search kb-search--wide"
          placeholder="Search all documents…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {searching ? (
          <motion.div key="results" className="kb-list" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}>
            {results.length === 0 ? (
              <div className="table__empty">No pages match "{q.trim()}".</div>
            ) : results.map((p, i) => (
              <motion.a key={p.id} href={`/knowledge/${p.id}`} className="kb-item" onClick={(e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); navigate(`/knowledge/${p.id}`); } }} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.028, duration: 0.34, ease: [0.22, 1, 0.36, 1] }} style={{ textDecoration: "none", color: "inherit" }}>
                <span className="kb-item__main">
                  <span className="kb-item__title">{p.title}</span>
                  <span className="kb-item__sub">
                    <ModuleIcon icon={bySlug[p.category]?.icon} size={14} />
                    {" "}{p.suburb || departmentLabel(p.department) || bySlug[p.category]?.label || ""}
                  </span>
                </span>
                <PageTypeBadge type={p.type} />
              </motion.a>
            ))}
          </motion.div>

        ) : loading || layoutItems === null ? (
          <div key="loading" className="table__empty">Loading knowledge base…</div>

        ) : editMode ? (
          // ── Edit mode: sectioned grid ───────────────────────────────────────
          // Each heading becomes a section header; its cards live in the sub-grid
          // below it. Empty sections show a DroppablePlaceholder — a useDroppable
          // zone (not sortable) so dnd-kit always registers a hit when the pointer
          // enters the empty area, even if no sortable card center is near.
          <DndContext sensors={sensors} collisionDetection={dragCollision} onDragOver={onDragOver} onDragEnd={onDragEnd}>
            {(() => {
              // Heading sections render FIRST (at the top) so they appear above the
              // root section. The flat draftItems array keeps headings at the end
              // (appended) so each heading section starts empty — cards live in the
              // root section until the user drags them in.
              const allSecs = groupBySections(draftItems);
              const headingSecs = allSecs.filter((s) => s.heading !== null);
              const rootSec = allSecs.find((s) => s.heading === null) ?? null;
              const visualSecs = rootSec ? [...headingSecs, rootSec] : headingSecs;
              const visualIds = visualSecs.flatMap((s) =>
                s.heading
                  ? [s.heading.id, ...s.cards.map((c) => c.id)]
                  : s.cards.map((c) => c.id)
              );
              return (
                <SortableContext items={visualIds} strategy={rectSortingStrategy}>
                  <div key="edit" className="kb-edit-sections" style={{ "--kb-card-min": `${cardMinWidth}px` }} data-tour="kb-cards">
                    {visualSecs.map(({ heading, cards }) => {
                      const secKey = heading?.id || "__root__";
                      const placeholderId = heading ? `${PLACEHOLDER_PREFIX}${heading.id}` : null;
                      return (
                        <div key={secKey} className={`kb-edit-section${heading ? " kb-edit-section--headed" : ""}`}>
                          {heading && (
                            <SortableEditHeading
                              key={heading.id}
                              item={heading}
                              onTextChange={updateHeadingText}
                              onDelete={deleteHeading}
                              onStyleChange={updateHeadingStyle}
                            />
                          )}
                          <div className={`kb-edit-section__cards${heading ? " kb-edit-section__cards--headed" : ""}`}>
                            {heading && (
                              <DroppablePlaceholder key={`${placeholderId}-${dragGen}`} id={placeholderId} />
                            )}
                            {cards.map((item) => {
                              const info = getCardEditInfo(item);
                              if (!info) return null;
                              return (
                                <SortableEditCard
                                  key={item.id}
                                  id={item.id}
                                  icon={info.icon}
                                  label={info.label}
                                  count={info.count}
                                  chip={info.chip}
                                />
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </SortableContext>
              );
            })()}
          </DndContext>

        ) : hasLayout ? (
          // ── Layout view mode: collapsible sections ─────────────────────────
          <motion.div
            key="layout"
            className="kb-layout-wrap"
            style={{ "--kb-card-min": `${cardMinWidth}px`, "--kb-label-size": `${labelFontSize}px` }}
            data-tour="kb-cards"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            {(() => {
              const allSecs = groupBySections(layoutItems);
              const headingSecs = allSecs.filter((s) => s.heading !== null);
              const rootSec = allSecs.find((s) => s.heading === null) ?? null;
              const viewSecs = rootSec ? [...headingSecs, rootSec] : headingSecs;
              return viewSecs.map(({ heading, cards }) => {
                const secId = heading?.id || "__root__";
                const isDropdown = heading?.dropdown === true;
                const collapsed = isDropdown && !collapsedSections.has(secId);
                return (
                  <div key={secId} className={`kb-section${heading ? " kb-section--headed" : ""}`}>
                    {heading && (
                      <button
                        className={`kb-section-heading${isDropdown ? " kb-section-heading--dropdown" : ""}`}
                        style={{
                          color: HEADING_COLOR_STYLE[heading.color || "default"],
                          fontSize: HEADING_SIZE_STYLE[heading.size || "md"],
                          cursor: isDropdown ? "pointer" : "default",
                        }}
                        onClick={() => isDropdown && toggleSection(secId)}
                      >
                        <span className="kb-section-heading__text">{heading.text || "Section"}</span>
                        {isDropdown && (
                          <span className={`kb-section-chevron-badge${collapsed ? " kb-section-chevron-badge--collapsed" : ""}`}>
                            <svg
                              className={`kb-section-chevron${collapsed ? " kb-section-chevron--up" : ""}`}
                              viewBox="0 0 24 24" width="13" height="13" fill="none"
                              stroke="currentColor" strokeWidth="2.5"
                            >
                              <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          </span>
                        )}
                      </button>
                    )}
                    <AnimatePresence initial={false}>
                      {!collapsed && (
                        <motion.div
                          key="cards"
                          className="kb-section-cards"
                          variants={gridStagger}
                          initial="hidden"
                          animate="show"
                          exit={{ opacity: 0, height: 0, overflow: "hidden", transition: { duration: 0.18 } }}
                        >
                          {cards.map((item) => renderViewCard(item))}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              });
            })()}
            {(() => {
              const orphans = Object.entries(cardCatalog)
                .filter(([key, entry]) => !referencedSet.has(key) && !entry.mod?.removed)
                .map(([key, entry]) => {
                  const kind = entry.kind;
                  const ref = kind === "module" ? entry.mod.slug : entry.deptValue;
                  return renderViewCard({ id: key, type: "card", kind, ref });
                })
                .filter(Boolean);
              if (orphans.length === 0) return null;
              return (
                <div className="kb-section">
                  <motion.div className="kb-section-cards" variants={gridStagger} initial="hidden" animate="show">
                    {orphans}
                  </motion.div>
                </div>
              );
            })()}
          </motion.div>

        ) : flatGrid}
      </AnimatePresence>

      {/* Mobile FAB — admin-only, direct action, hidden on desktop via CSS */}
      {admin && !editMode && (
        <button
          className="kb-mobile-fab"
          onClick={() => setModuleEdit({})}
          aria-label="Add module"
        >
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </button>
      )}

    </div>
  );
}
