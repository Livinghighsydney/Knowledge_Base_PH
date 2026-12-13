import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";

import ResizableVideoView from "./ResizableVideoView.jsx";

// An uploaded video file, rendered as an HTML5 <video controls> player. Block,
// atomic. A persisted `width` (px) is drawn + drag-resized by the node view and
// serialized to the <video>, so the size survives save/reload and shows the same
// in read-only view. CSS caps it to the content column so a big video can never
// blow out the page layout.
export default Node.create({
  name: "video",
  group: "block",
  atom: true,
  selectable: true,
  draggable: false,

  addAttributes() {
    return {
      src: { default: null, parseHTML: (el) => el.getAttribute("src") },
      width: {
        default: null,
        parseHTML: (el) => {
          const a = el.getAttribute("width");
          if (a) return parseInt(a, 10) || null;
          const s = el.style?.width?.replace("px", "");
          return s ? parseInt(s, 10) || null : null;
        },
        // Width serialized as a plain attribute (an inline width style is stripped
        // by the HTML sanitizer); read back on load by parseHTML above.
        renderHTML: (attrs) => (attrs.width ? { width: attrs.width } : {}),
      },
    };
  },

  parseHTML() {
    return [{ tag: "video" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "video",
      mergeAttributes(HTMLAttributes, {
        class: "rte-video",
        controls: "true",
        preload: "metadata",
        playsinline: "true",
      }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ResizableVideoView);
  },
});
