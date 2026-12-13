import { NodeViewWrapper } from "@tiptap/react";

// Node view for iframe embeds (RICOH360 tours, YouTube, etc.). Renders the same
// markup as renderHTML, plus a × button (editor only) to remove the embed. An
// overlay sits over the iframe while editing so a click selects/deletes the node
// instead of being swallowed by the embedded page.
export default function IframeView({ node, deleteNode, editor }) {
  const { src, width, height, frameborder, allowfullscreen } = node.attrs;
  const editable = editor.isEditable;

  return (
    <NodeViewWrapper as="div" className="rte-embed-wrap">
      <div className="rte-embed">
        <iframe
          src={src}
          width={width}
          height={height}
          frameBorder={frameborder}
          allowFullScreen={allowfullscreen === "true" || allowfullscreen === true}
          loading="lazy"
        />
        {editable && <div className="rte-embed__mask" contentEditable={false} />}
      </div>
      {editable && (
        <button
          type="button"
          className="media-del"
          contentEditable={false}
          onClick={() => deleteNode()}
          title="Remove embed"
          aria-label="Remove embed"
        >
          ×
        </button>
      )}
    </NodeViewWrapper>
  );
}
