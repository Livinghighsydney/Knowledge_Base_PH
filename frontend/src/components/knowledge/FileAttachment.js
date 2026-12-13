import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";

import FileAttachmentView from "./FileAttachmentView.jsx";

// A downloadable file-attachment card (PDF/Word/etc). An atomic *inline* node
// that renders as `<a class="file-attach">` — the same markup the migration
// emits, so migrated and hand-attached files look identical in the editor and
// read view. Inline (like images) so consecutive attachments flow into a
// horizontal row and wrap, instead of each dropping onto its own line.
const ICON = "📄"; // 📄

const extOf = (name = "") =>
  (name.includes(".") ? name.split(".").pop() : "").toUpperCase().slice(0, 4);

export default Node.create({
  name: "fileAttachment",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  draggable: false,

  addAttributes() {
    return {
      href: { default: null, parseHTML: (el) => el.getAttribute("href") },
      name: {
        default: "File",
        parseHTML: (el) => el.getAttribute("data-name") || el.textContent || "File",
      },
      size: { default: "", parseHTML: (el) => el.getAttribute("data-size") || "" },
      uid: {
        default: () => `fa_${Math.random().toString(36).slice(2, 9)}`,
        parseHTML: (el) => el.getAttribute("data-uid") || `fa_${Math.random().toString(36).slice(2, 9)}`,
        renderHTML: (attrs) => attrs.uid ? { "data-uid": attrs.uid } : {},
      },
    };
  },

  parseHTML() {
    // Higher priority than the Link mark's `a[href]` rule, so a saved
    // `<a class="file-attach">` re-parses as this node (not a plain link) —
    // otherwise the card loses its proxy wrapping and reverts to the raw URL.
    return [{ tag: "a.file-attach", priority: 100 }];
  },

  addNodeView() {
    return ReactNodeViewRenderer(FileAttachmentView);
  },

  renderHTML({ node }) {
    const { href, name, size } = node.attrs;
    return [
      "a",
      mergeAttributes({
        class: "file-attach",
        href,
        "data-name": name,
        "data-size": size,
        target: "_blank",
        rel: "noopener",
      }),
      ["span", { class: "file-attach__icon", "data-ext": extOf(name) }, ICON],
      [
        "span",
        { class: "file-attach__body" },
        ["span", { class: "file-attach__name" }, name || "File"],
        ["span", { class: "file-attach__size" }, size || ""],
      ],
    ];
  },
});
