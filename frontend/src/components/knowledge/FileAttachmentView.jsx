import { NodeViewWrapper } from "@tiptap/react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import { proxyFileUrl } from "../../api/media.js";
import { useAttachDndActive } from "./FileAttachmentDnd.jsx";

const extOf = (name = "") =>
  (name.includes(".") ? name.split(".").pop() : "").toUpperCase().slice(0, 4);

export default function FileAttachmentView({ node, deleteNode, editor }) {
  const { href, name, size, uid } = node.attrs;
  const editable   = editor.isEditable;
  const dndActive  = useAttachDndActive();

  const sortableId = uid || href || "unset";

  const {
    attributes, listeners,
    setNodeRef,
    transform, transition,
    isDragging,
  } = useSortable({ id: sortableId });

  // Only apply dnd-kit styles when we're inside the provider (edit mode).
  const dndStyle = (editable && dndActive) ? {
    transform: CSS.Transform.toString(transform),
    transition,
    // Hide the original node while its DragOverlay clone follows the cursor.
    opacity:  isDragging ? 0 : undefined,
    zIndex:   isDragging ? 0 : undefined,
  } : {};

  return (
    <NodeViewWrapper
      as="span"
      className={`file-attach-wrap${isDragging ? " file-attach-wrap--dragging" : ""}`}
      ref={setNodeRef}
      style={dndStyle}
    >
      {editable && (
        <span
          className="file-attach__drag"
          contentEditable={false}
          title="Drag to reorder"
          aria-label="Drag to reorder"
          {...attributes}
          {...listeners}
          onMouseDown={(e) => {
            // Prevent ProseMirror from handling this mousedown — it would update
            // the cursor position and fire a transaction that disrupts the drag.
            e.preventDefault();
            e.stopPropagation();
            listeners?.onMouseDown?.(e);
          }}
        >⠿</span>
      )}
      <a
        className="file-attach"
        href={proxyFileUrl(href)}
        data-name={name}
        data-size={size}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => {
          if (editable || !href) e.preventDefault();
        }}
      >
        <span className="file-attach__icon" data-ext={extOf(name)}>📄</span>
        <span className="file-attach__body">
          <span className="file-attach__name">{name || "File"}</span>
          <span className="file-attach__size">{size}</span>
        </span>
      </a>
      {editable && (
        <button
          type="button"
          className="file-attach__del"
          onClick={() => deleteNode()}
          title="Remove attachment"
          contentEditable={false}
          aria-label="Remove attachment"
        >
          ×
        </button>
      )}
    </NodeViewWrapper>
  );
}
