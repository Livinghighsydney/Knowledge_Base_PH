import { useRef } from "react";
import { NodeViewWrapper } from "@tiptap/react";

// Node view for uploaded videos: an HTML5 player with a corner handle you drag
// to resize. Only width changes (height stays auto, keeping the aspect ratio),
// and it's capped to the editor's content width so a large video can never blow
// out the layout.
export default function ResizableVideoView({ node, updateAttributes, deleteNode, selected, editor }) {
  const { src, width } = node.attrs;
  const vidRef = useRef(null);

  const startResize = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = vidRef.current.offsetWidth;
    // Never wider than the editable text column, else the video stretches the
    // whole editor/card. The ProseMirror surface is the available content width.
    const maxWidth =
      editor?.view?.dom?.clientWidth ||
      vidRef.current.parentElement?.clientWidth ||
      Infinity;

    const onMove = (ev) => {
      const raw = Math.round(startWidth + (ev.clientX - startX));
      const w = Math.min(maxWidth, Math.max(160, raw));
      if (vidRef.current) vidRef.current.style.width = `${w}px`;
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      if (vidRef.current) updateAttributes({ width: vidRef.current.offsetWidth });
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  return (
    <NodeViewWrapper className="rte-video-block">
      <span className={`rte-video-wrap ${selected ? "is-selected" : ""}`}>
        <video
          ref={vidRef}
          src={src}
          className="rte-video"
          controls
          preload="metadata"
          playsInline
          draggable={false}
          style={width ? { width: `${width}px` } : undefined}
        />
        {editor.isEditable && (
          <>
            <button
              type="button"
              className="media-del"
              contentEditable={false}
              onClick={() => deleteNode()}
              title="Remove video"
              aria-label="Remove video"
            >
              ×
            </button>
            <span
              className="rte-video-handle rte-video-handle--se"
              onMouseDown={startResize}
              title="Drag to resize"
            />
          </>
        )}
      </span>
    </NodeViewWrapper>
  );
}
