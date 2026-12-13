import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import Button from "../ui/Button.jsx";

// Square viewport (px) the image is cropped to. Output is rendered at OUTPUT.
const VIEWPORT = 300;
const OUTPUT = 512;
const MAX_ZOOM = 3;

/**
 * Avatar adjust modal: shows the size/format guidance and lets the user pan +
 * zoom the picked image inside a circular frame before it's uploaded.
 * Calls `onApply(blob)` with a square 512×512 JPEG of the visible area.
 */
export default function AvatarCropModal({ file, maxMb = 5, onApply, onCancel }) {
  const imgRef = useRef(new Image());
  const dragRef = useRef(null);

  const [ready, setReady] = useState(false);
  const [nat, setNat] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 }); // image top-left within viewport
  const [working, setWorking] = useState(false);

  // Cover-fit scale so the shorter side fills the viewport at zoom = 1.
  const baseScale = nat.w && nat.h ? VIEWPORT / Math.min(nat.w, nat.h) : 1;
  const scale = baseScale * zoom;
  const dispW = nat.w * scale;
  const dispH = nat.h * scale;

  // Keep the image covering the viewport (no empty gaps).
  const clamp = (x, y) => ({
    x: Math.min(0, Math.max(VIEWPORT - dispW, x)),
    y: Math.min(0, Math.max(VIEWPORT - dispH, y)),
  });

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const img = imgRef.current;
    img.onload = () => {
      setNat({ w: img.naturalWidth, h: img.naturalHeight });
      setReady(true);
    };
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // Center the image once its natural size is known.
  useEffect(() => {
    if (!ready) return;
    setOffset(clamp((VIEWPORT - dispW) / 2, (VIEWPORT - dispH) / 2));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // Zoom around the centre of the frame so the focal point stays put.
  function onZoom(next) {
    const oldScale = baseScale * zoom;
    const newScale = baseScale * next;
    setOffset((o) => {
      const focalX = (VIEWPORT / 2 - o.x) / oldScale;
      const focalY = (VIEWPORT / 2 - o.y) / oldScale;
      const nx = VIEWPORT / 2 - focalX * newScale;
      const ny = VIEWPORT / 2 - focalY * newScale;
      const ndW = nat.w * newScale;
      const ndH = nat.h * newScale;
      return {
        x: Math.min(0, Math.max(VIEWPORT - ndW, nx)),
        y: Math.min(0, Math.max(VIEWPORT - ndH, ny)),
      };
    });
    setZoom(next);
  }

  function onPointerDown(e) {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = { px: e.clientX, py: e.clientY, ox: offset.x, oy: offset.y };
  }
  function onPointerMove(e) {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.px;
    const dy = e.clientY - dragRef.current.py;
    setOffset(clamp(dragRef.current.ox + dx, dragRef.current.oy + dy));
  }
  function onPointerUp() {
    dragRef.current = null;
  }

  async function apply() {
    setWorking(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = OUTPUT;
      canvas.height = OUTPUT;
      const ctx = canvas.getContext("2d");
      // White backing so any transparency flattens cleanly in the JPEG.
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, OUTPUT, OUTPUT);

      // Map the square viewport back to source-image pixels.
      const srcX = -offset.x / scale;
      const srcY = -offset.y / scale;
      const srcSize = VIEWPORT / scale;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(imgRef.current, srcX, srcY, srcSize, srcSize, 0, 0, OUTPUT, OUTPUT);

      const blob = await new Promise((res) => canvas.toBlob(res, "image/jpeg", 0.9));
      onApply(blob);
    } finally {
      setWorking(false);
    }
  }

  return createPortal(
    <div className="modal-overlay" onMouseDown={onCancel}>
      <div className="modal crop-modal" onMouseDown={(e) => e.stopPropagation()}>
        <button className="modal__close" onClick={onCancel} aria-label="Close">×</button>
        <p className="eyebrow modal__kicker">Profile photo</p>
        <h3 className="modal__title">Adjust your photo</h3>
        <p className="modal__sub">
          Drag to reposition and use the slider to zoom. Your photo is saved as a
          square, so the area inside the circle is what everyone sees.
        </p>

        <div className="crop-specs">
          <span>◻ Square · saved at {OUTPUT}×{OUTPUT}px</span>
          <span>🖼 JPG, PNG or GIF</span>
          <span>⛁ Up to {maxMb} MB</span>
        </div>

        <div
          className="crop-stage"
          style={{ width: VIEWPORT, height: VIEWPORT }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {ready && (
            <img
              className="crop-stage__img"
              src={imgRef.current.src}
              alt="Adjust avatar"
              draggable={false}
              style={{
                width: dispW,
                height: dispH,
                transform: `translate(${offset.x}px, ${offset.y}px)`,
              }}
            />
          )}
          <div className="crop-stage__mask" />
        </div>

        <div className="crop-zoom">
          <span className="crop-zoom__icon crop-zoom__icon--sm">▬</span>
          <input
            type="range"
            min="1"
            max={MAX_ZOOM}
            step="0.01"
            value={zoom}
            onChange={(e) => onZoom(Number(e.target.value))}
            aria-label="Zoom"
          />
          <span className="crop-zoom__icon">▬</span>
        </div>

        <div className="modal__actions modal__actions--end">
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button onClick={apply} loading={working} disabled={!ready}>
            Apply &amp; upload
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
