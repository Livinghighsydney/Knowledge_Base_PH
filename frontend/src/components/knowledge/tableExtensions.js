import { Table, TableRow, TableHeader, TableCell } from "@tiptap/extension-table";

// Table node extended with a persisted `width` (px). Column widths are handled
// by the built-in column-resizing plugin (per-cell `colwidth`); this extra
// attribute lets the whole table be scaled from the bottom-right grip and have
// that size survive save/reload and show identically in the read-only view.
const TableWithWidth = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: null,
        parseHTML: (el) => {
          const w = el.style?.width?.replace("px", "");
          return w ? parseInt(w, 10) || null : null;
        },
        renderHTML: (attrs) =>
          attrs.width ? { style: `width: ${attrs.width}px` } : {},
      },
    };
  },
}).configure({ resizable: true });

export const tableExtensions = [TableWithWidth, TableRow, TableHeader, TableCell];
