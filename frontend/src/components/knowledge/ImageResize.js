import Image from "@tiptap/extension-image";
import { mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";

import ResizableImageView from "./ResizableImageView.jsx";

// Base image node + a persisted `width` (px) + a React node view that draws a
// drag handle for cursor resizing. Width serializes to the <img> so it survives
// save/reload and shows the same size in read-only view.
//
// `inline` so consecutive images flow as inline content (a horizontal, wrapping
// gallery — Papyrs-style) instead of each taking its own block line. Loose
// top-level <img> runs are wrapped by ProseMirror into a paragraph on load.
export default Image.extend({
  inline: true,
  group: "inline",
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: null,
        parseHTML: (el) => {
          const attr = el.getAttribute("width");
          if (attr) return parseInt(attr, 10) || null;
          const styleW = el.style?.width?.replace("px", "");
          return styleW ? parseInt(styleW, 10) || null : null;
        },
        renderHTML: () => ({}),
      },
      // Height persisted alongside width so the image can be stretched
      // independently (Word-style deform). When absent, height stays auto and
      // aspect ratio is preserved. width/height are combined into one style
      // string below so they don't clobber each other.
      height: {
        default: null,
        parseHTML: (el) => {
          const attr = el.getAttribute("height");
          if (attr) return parseInt(attr, 10) || null;
          const styleH = el.style?.height?.replace("px", "");
          return styleH ? parseInt(styleH, 10) || null : null;
        },
        renderHTML: () => ({}),
      },
      // Alignment persisted as a plain attribute (survives HTML sanitization,
      // unlike an inline text-align style). Read back on load; applied by the
      // node view. left | center | right.
      align: {
        default: null,
        parseHTML: (el) =>
          el.getAttribute("data-align") ||
          el.closest?.("[data-align]")?.getAttribute("data-align") ||
          null,
        renderHTML: (attrs) => (attrs.align ? { "data-align": attrs.align } : {}),
      },
      // A short label shown beneath the image (Papyrs-style "Room 1", "Room 2").
      // Persisted as data-caption so it survives HTML sanitization, and rendered
      // under the image by the node view in both edit and read-only modes.
      caption: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-caption") || null,
        renderHTML: (attrs) =>
          attrs.caption ? { "data-caption": attrs.caption } : {},
      },
      // Thumbnail fit mode. When set (usually "cover"), the image fills a fixed
      // width×height box and is cropped to fit — so a row of photos becomes an
      // even grid of same-size thumbnails. Null = the original free-resize
      // (stretch) behaviour. Persisted as data-fit so it survives sanitization.
      fit: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-fit") || el.style?.objectFit || null,
        renderHTML: (attrs) => (attrs.fit ? { "data-fit": attrs.fit } : {}),
      },
      // Which part of the photo shows inside a cropped (fit=cover) box, as an
      // "x% y%" object-position. Set by dragging the photo within its box.
      // Persisted as data-pos so it survives sanitization.
      objectPosition: {
        default: null,
        parseHTML: (el) =>
          el.getAttribute("data-pos") || el.style?.objectPosition || null,
        renderHTML: (attrs) =>
          attrs.objectPosition ? { "data-pos": attrs.objectPosition } : {},
      },
    };
  },
  // Combine width/height into a single style string (and mirror them as
  // width/height HTML attrs) so read-only view and reload show the exact size.
  renderHTML({ node, HTMLAttributes }) {
    const { width, height, fit, objectPosition } = node.attrs;
    const rest = HTMLAttributes;
    const style = [
      width ? `width: ${width}px` : null,
      height ? `height: ${height}px` : null,
      fit ? `object-fit: ${fit}` : null,
      fit && objectPosition ? `object-position: ${objectPosition}` : null,
    ]
      .filter(Boolean)
      .join("; ");
    const extra = {};
    if (width) extra.width = width;
    if (height) extra.height = height;
    if (style) extra.style = style;
    return ["img", mergeAttributes(rest, extra)];
  },
  addNodeView() {
    return ReactNodeViewRenderer(ResizableImageView);
  },
});
