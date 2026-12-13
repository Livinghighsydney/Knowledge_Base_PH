import { useEffect, useRef, useState } from "react";
import { NodeViewWrapper } from "@tiptap/react";

// The 8 resize handles, MS-Word style: four corners + four edges.
//   axisX / axisY = which dimension a handle drives and in which direction.
//   +1 grows when the pointer moves right/down, -1 grows when it moves
//   left/up, 0 = that dimension is left untouched.
// Edges drive a single dimension (left/right = width, top/bottom = height);
// corners drive both at once, so the picture can be stretched freely
// (Word-style deform — no forced aspect ratio).
const HANDLES = [
  { key: "nw", axisX: -1, axisY: -1 },
  { key: "n", axisX: 0, axisY: -1 },
  { key: "ne", axisX: 1, axisY: -1 },
  { key: "e", axisX: 1, axisY: 0 },
  { key: "se", axisX: 1, axisY: 1 },
  { key: "s", axisX: 0, axisY: 1 },
  { key: "sw", axisX: -1, axisY: 1 },
  { key: "w", axisX: -1, axisY: 0 },
];

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// "x% y%" object-position -> [x, y] numbers (defaults to centred).
function parsePos(pos) {
  const m = String(pos || "").match(/(-?\d+(?:\.\d+)?)%\s+(-?\d+(?:\.\d+)?)%/);
  return m ? [parseFloat(m[1]), parseFloat(m[2])] : [50, 50];
}

// Node view for images: drag any of the 8 handles to resize (live width×height
// readout), type exact dimensions, toggle a fixed square "crop" box, and — when
// cropped — drag the photo inside the box to choose which part shows.
export default function ResizableImageView({ node, updateAttributes, deleteNode, selected, editor }) {
  const { src, alt, title, width, height, align, caption, fit, objectPosition } = node.attrs;
  const imgRef = useRef(null);
  const cropped = fit === "cover";

  // Caption ("Room 1"…) is edited in a local draft and committed to the node on
  // blur — this avoids a transaction (and cursor jump) on every keystroke. Keep
  // it in sync when the node's caption changes from elsewhere (e.g. undo/redo)
  // while the field isn't being edited.
  const [draftCaption, setDraftCaption] = useState(caption || "");
  const captionRef = useRef(null);
  useEffect(() => {
    if (document.activeElement !== captionRef.current) {
      setDraftCaption(caption || "");
    }
  }, [caption]);

  const commitCaption = () => {
    const next = draftCaption.trim();
    if (next !== (caption || "")) updateAttributes({ caption: next || null });
  };

  // Live "W × H" badge shown while dragging a handle, and exact-dimension inputs.
  const [liveDims, setLiveDims] = useState(null); // { w, h } during a resize
  const [dimDraft, setDimDraft] = useState({ w: width || "", h: height || "" });
  const dimFocused = useRef(false);
  useEffect(() => {
    if (!dimFocused.current) setDimDraft({ w: width || "", h: height || "" });
  }, [width, height]);

  const commitDim = (key) => {
    const v = parseInt(dimDraft[key], 10);
    const attr = key === "w" ? "width" : "height";
    const current = key === "w" ? width : height;
    if (!Number.isNaN(v) && v >= 20) updateAttributes({ [attr]: Math.round(v) });
    else setDimDraft((d) => ({ ...d, [key]: current || "" }));
  };

  // Toggle a fixed square crop box. Turning it on makes a pre-sized square from
  // the current width; turning it off returns to free (natural-ratio) sizing.
  const toggleCrop = () => {
    if (cropped) {
      updateAttributes({ fit: null, height: null, objectPosition: null });
    } else {
      const size = width || Math.round(imgRef.current?.offsetWidth) || 200;
      updateAttributes({ fit: "cover", width: size, height: size });
    }
  };

  const startResize = (handle) => (e) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const startWidth = imgRef.current.offsetWidth;
    const startHeight = imgRef.current.offsetHeight;
    // Never let the image be dragged wider than the editable text column —
    // otherwise the oversized image stretches the whole editor/card. The
    // ProseMirror surface (editor.view.dom) is the available content width.
    const maxWidth =
      editor?.view?.dom?.clientWidth ||
      imgRef.current.parentElement?.clientWidth ||
      Infinity;

    const onMove = (ev) => {
      if (!imgRef.current) return;
      if (handle.axisX !== 0) {
        const raw = Math.round(startWidth + handle.axisX * (ev.clientX - startX));
        imgRef.current.style.width = `${Math.min(maxWidth, Math.max(40, raw))}px`;
      }
      if (handle.axisY !== 0) {
        const raw = Math.round(startHeight + handle.axisY * (ev.clientY - startY));
        imgRef.current.style.height = `${Math.max(40, raw)}px`;
      }
      setLiveDims({ w: imgRef.current.offsetWidth, h: imgRef.current.offsetHeight });
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      setLiveDims(null);
      if (!imgRef.current) return;
      const attrs = {};
      if (handle.axisX !== 0) attrs.width = imgRef.current.offsetWidth;
      if (handle.axisY !== 0) attrs.height = imgRef.current.offsetHeight;
      updateAttributes(attrs);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  // Drag the photo inside its crop box to reposition which part shows. Only when
  // the box is cropped AND the node is already selected (so a first click still
  // selects/handles the image normally). Maps pixel drag to object-position %
  // using the real cover overflow so 1px of drag = 1px of pan.
  const panPos = useRef(null);
  const startPan = (e) => {
    if (!editor.isEditable || !cropped || !selected) return;
    e.preventDefault();
    e.stopPropagation();
    const img = imgRef.current;
    const boxW = img.offsetWidth, boxH = img.offsetHeight;
    const natW = img.naturalWidth, natH = img.naturalHeight;
    if (!natW || !natH) return;
    const scale = Math.max(boxW / natW, boxH / natH);
    const overflowX = Math.max(0, natW * scale - boxW);
    const overflowY = Math.max(0, natH * scale - boxH);
    const [sx, sy] = parsePos(objectPosition);
    const startX = e.clientX, startY = e.clientY;
    const onMove = (ev) => {
      let nx = sx, ny = sy;
      if (overflowX > 0) nx = clamp(sx - ((ev.clientX - startX) * 100) / overflowX, 0, 100);
      if (overflowY > 0) ny = clamp(sy - ((ev.clientY - startY) * 100) / overflowY, 0, 100);
      img.style.objectPosition = `${nx}% ${ny}%`;
      panPos.current = { nx, ny };
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      if (panPos.current) {
        updateAttributes({
          objectPosition: `${Math.round(panPos.current.nx)}% ${Math.round(panPos.current.ny)}%`,
        });
        panPos.current = null;
      }
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  // Inline wrapper (the node is inline) so consecutive images flow into a
  // wrapping horizontal row. The inner figure hugs the image so the resize
  // handles stay pinned to the image's edges regardless of alignment.
  return (
    <NodeViewWrapper
      as="span"
      className="rte-img-align"
      data-align={align || undefined}
    >
      {/* Exact-size + crop tools, shown above the selected image (editor only). */}
      {editor.isEditable && selected && (
        <span
          className="rte-img-tools"
          contentEditable={false}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <input
            className="rte-img-dim"
            type="number"
            min="20"
            value={dimDraft.w}
            title="Width (px)"
            onFocus={() => { dimFocused.current = true; }}
            onChange={(e) => setDimDraft((d) => ({ ...d, w: e.target.value }))}
            onBlur={() => { dimFocused.current = false; commitDim("w"); }}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") e.currentTarget.blur(); }}
          />
          <span className="rte-img-tools__x">×</span>
          <input
            className="rte-img-dim"
            type="number"
            min="20"
            value={dimDraft.h}
            placeholder="auto"
            title="Height (px)"
            onFocus={() => { dimFocused.current = true; }}
            onChange={(e) => setDimDraft((d) => ({ ...d, h: e.target.value }))}
            onBlur={() => { dimFocused.current = false; commitDim("h"); }}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") e.currentTarget.blur(); }}
          />
          <button
            type="button"
            className={`rte-img-tools__btn ${cropped ? "is-on" : ""}`}
            onClick={toggleCrop}
            title={cropped ? "Back to free sizing" : "Crop to a fixed square box"}
          >
            {cropped ? "Free" : "Crop"}
          </button>
        </span>
      )}
      <span className={`rte-img-wrap ${selected ? "is-selected" : ""}`}>
        <img
          ref={imgRef}
          src={src}
          alt={alt || ""}
          title={title || ""}
          className={`rte-img ${editor.isEditable && cropped && selected ? "is-pannable" : ""}`}
          draggable={false}
          onMouseDown={startPan}
          style={{
            width: width ? `${width}px` : undefined,
            height: height ? `${height}px` : undefined,
            objectFit: fit || undefined,
            objectPosition: fit && objectPosition ? objectPosition : undefined,
          }}
        />
        {liveDims && (
          <span className="rte-img-dimbadge" contentEditable={false}>
            {liveDims.w} × {liveDims.h}
          </span>
        )}
        {/* Label overlay, Papyrs-style: a dark badge pinned to the image's
            bottom-left corner. Editable field in the editor; static badge in
            read-only view (hidden when empty). */}
        {editor.isEditable ? (
          <input
            ref={captionRef}
            className="rte-img-caption rte-img-caption--input"
            type="text"
            value={draftCaption}
            placeholder="Label"
            contentEditable={false}
            onChange={(e) => setDraftCaption(e.target.value)}
            onBlur={commitCaption}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            onMouseDown={(e) => e.stopPropagation()}
          />
        ) : (
          caption && <span className="rte-img-caption">{caption}</span>
        )}
        {editor.isEditable && (
          <>
            <button
              type="button"
              className="media-del"
              contentEditable={false}
              onClick={() => deleteNode()}
              title="Remove image"
              aria-label="Remove image"
            >
              ×
            </button>
            {HANDLES.map((h) => (
              <span
                key={h.key}
                className={`rte-img-handle rte-img-handle--${h.key}`}
                onMouseDown={startResize(h)}
                title="Drag to resize"
              />
            ))}
          </>
        )}
      </span>
    </NodeViewWrapper>
  );
}
