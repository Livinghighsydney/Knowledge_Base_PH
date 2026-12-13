import { useEffect, useState } from "react";
import { TableMap } from "@tiptap/pm/tables";
import { Selection } from "@tiptap/pm/state";

// Editor-only overlay that draws two grips on the table the cursor is inside:
//   • top-left  → drag to MOVE the whole table to another spot in the document
//                 flow (a drop-line shows where it will land).
//   • bottom-right → drag to RESIZE the whole table (scales every column width
//                 proportionally and stores an overall width on the table).
// Read view never renders this — it just shows the table at its saved size.

// The table node + its document position, found from the current selection.
function findTable(state) {
  const $from = state.selection.$from;
  for (let d = $from.depth; d > 0; d--) {
    const node = $from.node(d);
    if (node.type.name === "table") return { node, pos: $from.before(d) };
  }
  return null;
}

// The <table> DOM element the selection sits in.
function tableDom(view) {
  const dom = view.domAtPos(view.state.selection.from)?.node;
  const el = dom?.nodeType === 3 ? dom.parentElement : dom;
  return el?.closest?.("table") || null;
}

// Top-level blocks with their doc position + live DOM rect, for drop targeting.
function topBlocks(view) {
  const doc = view.state.doc;
  const blocks = [];
  let pos = 0;
  for (let i = 0; i < doc.childCount; i++) {
    const child = doc.child(i);
    blocks.push({ pos, dom: view.nodeDOM(pos) });
    pos += child.nodeSize;
  }
  return { blocks, end: pos };
}

// Where a drop at vertical position `clientY` would land: the doc position to
// insert at, and the screen Y to draw the indicator line.
function computeDrop(view, clientY) {
  const { blocks, end } = topBlocks(view);
  for (const b of blocks) {
    const r = b.dom?.getBoundingClientRect?.();
    if (!r) continue;
    if (clientY < r.top + r.height / 2) return { target: b.pos, indicatorY: r.top };
  }
  const last = blocks[blocks.length - 1];
  const r = last?.dom?.getBoundingClientRect?.();
  return { target: end, indicatorY: r ? r.bottom : 0 };
}

// Per-column pixel widths read off the first row (spanned cells split evenly).
function currentColWidths(tableEl) {
  const row = tableEl.querySelector("tr");
  const widths = [];
  if (row) {
    for (const cell of row.children) {
      const span = parseInt(cell.getAttribute("colspan") || "1", 10);
      const w = cell.getBoundingClientRect().width / span;
      for (let i = 0; i < span; i++) widths.push(Math.max(30, Math.round(w)));
    }
  }
  return widths;
}

// Apply per-column widths to every cell (via `colwidth`) and the overall width
// to the table node. `addToHistory:false` keeps the drag from flooding undo.
function scaleTable(view, tablePos, widths, addToHistory) {
  const state = view.state;
  const table = state.doc.nodeAt(tablePos);
  if (!table || table.type.name !== "table") return;
  const map = TableMap.get(table);
  const start = tablePos + 1;
  let tr = state.tr;
  for (let col = 0; col < map.width; col++) {
    for (let row = 0; row < map.height; row++) {
      const idx = row * map.width + col;
      if (row && map.map[idx] === map.map[idx - map.width]) continue; // rowspan dup
      const cellPos = map.map[idx];
      const cell = table.nodeAt(cellPos);
      if (!cell) continue;
      const colspan = cell.attrs.colspan || 1;
      const at = colspan === 1 ? 0 : col - map.colCount(cellPos);
      const colwidth = cell.attrs.colwidth ? cell.attrs.colwidth.slice() : new Array(colspan).fill(0);
      if (colwidth[at] === widths[col]) continue;
      colwidth[at] = widths[col];
      tr = tr.setNodeMarkup(start + cellPos, null, { ...cell.attrs, colwidth });
    }
  }
  const total = widths.reduce((a, b) => a + b, 0);
  tr = tr.setNodeMarkup(tablePos, null, { ...table.attrs, width: total });
  if (!addToHistory) tr = tr.setMeta("addToHistory", false);
  if (tr.docChanged) view.dispatch(tr);
}

// Move the table node from its range to `target` (a top-level insert position).
function moveTable(view, info, target) {
  const { node, pos } = info;
  const from = pos;
  const to = pos + node.nodeSize;
  if (target >= from && target <= to) return; // dropped on itself → no-op
  let tr = view.state.tr;
  tr.delete(from, to);
  const mapped = tr.mapping.map(target, -1);
  tr.insert(mapped, node);
  // Keep the cursor with the table so its grips stay visible after the move.
  tr.setSelection(Selection.near(tr.doc.resolve(mapped + 1)));
  view.dispatch(tr.scrollIntoView());
}

export default function TableTools({ editor, containerRef }) {
  const [rect, setRect] = useState(null); // grip box, relative to container
  const [dropY, setDropY] = useState(null); // move indicator, relative to container

  useEffect(() => {
    if (!editor) return;
    const recompute = () => {
      const view = editor.view;
      const container = containerRef.current;
      if (!container || !editor.isActive("table")) return setRect(null);
      const el = tableDom(view);
      if (!el) return setRect(null);
      const t = el.getBoundingClientRect();
      const c = container.getBoundingClientRect();
      setRect({ left: t.left - c.left, top: t.top - c.top, width: t.width, height: t.height });
    };
    editor.on("selectionUpdate", recompute);
    editor.on("transaction", recompute);
    window.addEventListener("scroll", recompute, true);
    window.addEventListener("resize", recompute);
    recompute();
    return () => {
      editor.off("selectionUpdate", recompute);
      editor.off("transaction", recompute);
      window.removeEventListener("scroll", recompute, true);
      window.removeEventListener("resize", recompute);
    };
  }, [editor, containerRef]);

  if (!rect) return null;

  const onMoveStart = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const view = editor.view;
    const info = findTable(view.state);
    if (!info) return;
    let target = null;
    const onMove = (ev) => {
      const res = computeDrop(view, ev.clientY);
      target = res.target;
      const c = containerRef.current.getBoundingClientRect();
      setDropY(res.indicatorY - c.top);
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      setDropY(null);
      if (target != null) moveTable(view, info, target);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const onResizeStart = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const view = editor.view;
    const info = findTable(view.state);
    const el = tableDom(view);
    if (!info || !el) return;
    const startX = e.clientX;
    const startWidths = currentColWidths(el);
    const startTotal = startWidths.reduce((a, b) => a + b, 0) || 1;
    const maxWidth = view.dom.clientWidth || Infinity;
    const minTotal = startWidths.length * 30;
    const onMove = (ev) => {
      const total = Math.max(minTotal, Math.min(maxWidth, Math.round(startTotal + (ev.clientX - startX))));
      const factor = total / startTotal;
      const widths = startWidths.map((w) => Math.max(30, Math.round(w * factor)));
      scaleTable(view, info.pos, widths, false);
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      // Commit one history entry so the whole resize is a single undo.
      const el2 = tableDom(view);
      if (el2) scaleTable(view, info.pos, currentColWidths(el2), true);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  return (
    <>
      <button
        type="button"
        className="rte-table-grip rte-table-grip--move"
        style={{ left: rect.left - 13, top: rect.top - 13 }}
        onMouseDown={onMoveStart}
        title="Drag to move this table"
        aria-label="Move table"
        contentEditable={false}
      >
        <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor">
          <circle cx="8" cy="6" r="1.4" /><circle cx="12" cy="6" r="1.4" /><circle cx="16" cy="6" r="1.4" />
          <circle cx="8" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="16" cy="12" r="1.4" />
          <circle cx="8" cy="18" r="1.4" /><circle cx="12" cy="18" r="1.4" /><circle cx="16" cy="18" r="1.4" />
        </svg>
      </button>
      <span
        className="rte-table-grip rte-table-grip--resize"
        style={{ left: rect.left + rect.width - 7, top: rect.top + rect.height - 7 }}
        onMouseDown={onResizeStart}
        title="Drag to resize this table"
        aria-label="Resize table"
        contentEditable={false}
      />
      {dropY != null && <div className="rte-table-dropline" style={{ top: dropY }} />}
    </>
  );
}
