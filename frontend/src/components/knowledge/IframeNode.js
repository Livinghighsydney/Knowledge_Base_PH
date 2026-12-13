import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";

import IframeView from "./IframeView.jsx";

// Renders <iframe> embeds (RICOH360 360° tours, YouTube, etc.) as atomic blocks.
export default Node.create({
  name: "iframe",
  group: "block",
  atom: true,
  selectable: true,
  draggable: false,

  addNodeView() {
    return ReactNodeViewRenderer(IframeView);
  },

  addAttributes() {
    return {
      src: { default: null },
      width: { default: "100%" },
      height: { default: "480" },
      frameborder: { default: "0" },
      allowfullscreen: { default: "true" },
    };
  },

  parseHTML() {
    return [{ tag: "iframe" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      { class: "rte-embed" },
      ["iframe", mergeAttributes(HTMLAttributes, { allowfullscreen: "true", loading: "lazy" })],
    ];
  },
});
