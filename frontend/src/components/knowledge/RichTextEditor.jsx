import { useEffect, useReducer, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Underline from "@tiptap/extension-underline";
import { TextAlign } from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import { FontFamily } from "@tiptap/extension-text-style/font-family";
import { FontSize } from "@tiptap/extension-text-style/font-size";
import { Color } from "@tiptap/extension-color";
import { Highlight } from "@tiptap/extension-highlight";
import { tableExtensions } from "./tableExtensions.js";
import TableTools from "./TableTools.jsx";

import Iframe from "./IframeNode.js";
import ImageResize from "./ImageResize.js";
import FileAttachment from "./FileAttachment.js";
import FileAttachmentDndProvider from "./FileAttachmentDnd.jsx";
import VideoNode from "./VideoNode.js";
import { uploadMedia } from "../../api/media.js";
import LinkPickerPopover from "./LinkPickerPopover.jsx";

// Font-family presets for the toolbar picker ([label, css-stack]). Stacks end in
// a generic family so an unavailable font degrades gracefully on the user's OS.
const FONTS = [
  ["Default", ""],
  // Sans-serif
  ["Arial", "Arial, Helvetica, sans-serif"],
  ["Arial Black", "'Arial Black', Gadget, sans-serif"],
  ["Helvetica", "Helvetica, Arial, sans-serif"],
  ["Verdana", "Verdana, Geneva, sans-serif"],
  ["Tahoma", "Tahoma, Geneva, sans-serif"],
  ["Trebuchet MS", "'Trebuchet MS', Tahoma, sans-serif"],
  ["Segoe UI", "'Segoe UI', Tahoma, sans-serif"],
  ["Calibri", "Calibri, Candara, Segoe, 'Segoe UI', sans-serif"],
  ["Candara", "Candara, Calibri, 'Segoe UI', sans-serif"],
  ["Gill Sans", "'Gill Sans', 'Gill Sans MT', Calibri, sans-serif"],
  ["Century Gothic", "'Century Gothic', 'Apple Gothic', sans-serif"],
  ["Franklin Gothic", "'Franklin Gothic Medium', 'Arial Narrow', sans-serif"],
  ["Futura", "Futura, 'Trebuchet MS', Arial, sans-serif"],
  ["Optima", "Optima, Segoe, 'Segoe UI', Candara, Calibri, Arial, sans-serif"],
  ["Geneva", "Geneva, Tahoma, Verdana, sans-serif"],
  ["Lucida Sans", "'Lucida Sans', 'Lucida Grande', 'Lucida Sans Unicode', sans-serif"],
  // Serif
  ["Times New Roman", "'Times New Roman', Times, serif"],
  ["Georgia", "Georgia, 'Times New Roman', serif"],
  ["Garamond", "Garamond, Baskerville, 'Times New Roman', serif"],
  ["Palatino", "'Palatino Linotype', Palatino, 'Book Antiqua', serif"],
  ["Book Antiqua", "'Book Antiqua', Palatino, 'Palatino Linotype', serif"],
  ["Cambria", "Cambria, Georgia, serif"],
  ["Constantia", "Constantia, Georgia, serif"],
  ["Baskerville", "Baskerville, 'Baskerville Old Face', Garamond, serif"],
  ["Didot", "Didot, 'Didot LT STD', 'Bodoni MT', Garamond, serif"],
  ["Perpetua", "Perpetua, Baskerville, serif"],
  ["Rockwell", "Rockwell, 'Courier Bold', Courier, Georgia, serif"],
  // Monospace
  ["Courier New", "'Courier New', Courier, monospace"],
  ["Consolas", "Consolas, 'Lucida Console', Monaco, monospace"],
  ["Lucida Console", "'Lucida Console', Monaco, monospace"],
  ["Monaco", "Monaco, Consolas, 'Courier New', monospace"],
  ["Menlo", "Menlo, Monaco, Consolas, monospace"],
  // Display / handwriting
  ["Impact", "Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif"],
  ["Comic Sans MS", "'Comic Sans MS', 'Comic Sans', cursive"],
  ["Brush Script MT", "'Brush Script MT', 'Brush Script Std', cursive"],
  ["Copperplate", "Copperplate, 'Copperplate Gothic Light', fantasy"],
  ["Papyrus", "Papyrus, fantasy"],
  ["Segoe Print", "'Segoe Print', 'Bradley Hand', Chilanka, cursive"],
  // Generic families
  ["Serif", "serif"],
  ["Sans-serif", "sans-serif"],
  ["Monospace", "monospace"],
];

// Numeric font-size presets (px) for the picker + up/down steppers.
const FONT_SIZES = [10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 32, 40, 48];
const DEFAULT_SIZE = 16; // matches .rte__content p base size

// bytes -> "0.6 MB" / "32 KB"
function humanSize(n) {
  if (!n && n !== 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

// Controlled-on-mount rich text editor. Initialize `content` once (parent should
// remount via `key` when switching pages) and bubble HTML up through onChange.
// Word-style toolbar: headings, marks, colour, alignment, lists, links, image
// (upload/URL), video (YouTube/Vimeo embed OR uploaded file, resizable), and
// PDF/Word attachment insertion.
// pageId: the ID of the page being edited (passed through to the link picker so
//   it can list sub-pages as link targets). Omit when creating a new page.
export default function RichTextEditor({ content, onChange, editable = true, pageId = null }) {
  const rteRef = useRef(null);
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ link: false }),
      Underline,
      TextStyle,
      FontFamily,
      FontSize,
      Color,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      // Tables: resizable columns + header row, plus a whole-table width attr
      // (see tableExtensions.js) used by the drag-to-resize grip.
      ...tableExtensions,
      ImageResize,
      Link.configure({ openOnClick: false, autolink: true, linkOnPaste: true }),
      Iframe,
      FileAttachment,
      VideoNode,
    ],
    content: content || "",
    editable,
    onUpdate: ({ editor }) => onChange?.(editor.getHTML()),
  });

  if (!editor) return null;

  return (
    <FileAttachmentDndProvider editor={editor} editable={editable}>
      <div className="rte" ref={rteRef}>
        {editable && <Toolbar editor={editor} pageId={pageId} />}
        {/* No inner scroll container: the document flows down the page and the
            window provides the single scrollbar (Papyrs-style). */}
        <EditorContent editor={editor} className="rte__content" />
        {/* Drag-to-move / drag-to-resize grips for the selected table (editor
            only — read view shows the table at its saved size). */}
        {editable && <TableTools editor={editor} containerRef={rteRef} />}
      </div>
    </FileAttachmentDndProvider>
  );
}

// ── Toolbar ─────────────────────────────────────────────────────────────────
function Toolbar({ editor, pageId }) {
  // Tiptap v3 doesn't re-render React on every transaction by default; force it
  // so active-state highlighting stays in sync with the cursor/selection.
  const [, force] = useReducer((x) => x + 1, 0);
  useEffect(() => {
    const update = () => force();
    editor.on("transaction", update);
    editor.on("selectionUpdate", update);
    return () => {
      editor.off("transaction", update);
      editor.off("selectionUpdate", update);
    };
  }, [editor]);

  const fileRef = useRef(null);
  const docRef = useRef(null);
  const videoRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadErr, setUploadErr] = useState("");

  // Format painter ("copy format"): arm on click, then apply the captured marks
  // to the next range the user selects in the document (Word-style, single use).
  const [painting, setPainting] = useState(false);
  const paintedMarks = useRef(null);

  const chain = () => editor.chain().focus();

  // Alignment works on both text blocks and a selected image. When an image is
  // selected we set its `align` attribute; otherwise we align the text block.
  const imageSelected = editor.isActive("image");
  const applyAlign = (dir) => {
    if (imageSelected) chain().updateAttributes("image", { align: dir }).run();
    else chain().setTextAlign(dir).run();
  };
  const alignActive = (dir) =>
    imageSelected
      ? editor.isActive("image", { align: dir })
      : editor.isActive({ textAlign: dir });

  const currentBlock = editor.isActive("heading", { level: 1 })
    ? "1"
    : editor.isActive("heading", { level: 2 })
    ? "2"
    : editor.isActive("heading", { level: 3 })
    ? "3"
    : "p";

  const setBlock = (val) => {
    if (val === "p") chain().setParagraph().run();
    else chain().toggleHeading({ level: Number(val) }).run();
  };

  // ── Font family & size ──
  // Current font family from the textStyle mark; "" means inherit (default).
  const currentFont = editor.getAttributes("textStyle").fontFamily || "";
  const setFont = (val) => {
    if (val) chain().setFontFamily(val).run();
    else chain().unsetFontFamily().run();
  };

  // Current size in px (numeric). Falls back to the base body size when unset so
  // the picker/steppers have a sane starting point.
  const currentSize = parseInt(editor.getAttributes("textStyle").fontSize, 10) || DEFAULT_SIZE;
  const setSize = (px) => chain().setFontSize(`${px}px`).run();
  const bumpSize = (dir) => {
    // Snap to the nearest preset in the given direction, then clamp.
    const next =
      dir > 0
        ? FONT_SIZES.find((s) => s > currentSize) ?? FONT_SIZES[FONT_SIZES.length - 1]
        : [...FONT_SIZES].reverse().find((s) => s < currentSize) ?? FONT_SIZES[0];
    setSize(next);
  };

  // Copy the formatting of the current selection, then paint it onto the next
  // range the user selects. Captures every mark except links.
  const copyFormat = () => {
    if (painting) {
      setPainting(false);
      return;
    }
    const marks = editor.state.selection.$from.marks().filter((m) => m.type.name !== "link");
    paintedMarks.current = marks;
    setPainting(true);
  };

  // While armed, apply the captured marks on the next mouse-up that leaves a
  // non-empty selection inside the editor, then disarm.
  useEffect(() => {
    if (!painting) return;
    const dom = editor.view.dom;
    const apply = () => {
      const { from, to, empty } = editor.state.selection;
      if (empty) return; // a plain click — stay armed until a range is selected
      let ch = editor.chain().focus().setTextSelection({ from, to }).unsetAllMarks();
      (paintedMarks.current || []).forEach((m) => {
        ch = ch.setMark(m.type.name, m.attrs);
      });
      ch.run();
      setPainting(false);
    };
    const cancelOnEsc = (e) => {
      if (e.key === "Escape") setPainting(false);
    };
    dom.addEventListener("mouseup", apply);
    document.addEventListener("keydown", cancelOnEsc);
    return () => {
      dom.removeEventListener("mouseup", apply);
      document.removeEventListener("keydown", cancelOnEsc);
    };
  }, [painting, editor]);

  const [linkPickerOpen, setLinkPickerOpen] = useState(false);
  const openLinkPicker = () => setLinkPickerOpen(true);

  const promptImageUrl = () => {
    const url = window.prompt("Image URL");
    if (url) chain().setImage({ src: normalizeUrl(url) }).run();
  };

  // Even up all photos into same-size square thumbnails (cropped to fit). If they
  // already all match, revert to their natural (free-resize) sizing — one button
  // toggles the whole document's gallery between "even grid" and "free".
  const THUMB = 200;
  const evenThumbnails = () => {
    const imgs = [];
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "image") imgs.push({ node, pos });
    });
    if (!imgs.length) return;
    const allEven = imgs.every(
      ({ node }) => node.attrs.fit === "cover" && node.attrs.width === THUMB && node.attrs.height === THUMB
    );
    const { tr } = editor.state;
    imgs.forEach(({ node, pos }) => {
      const attrs = allEven
        ? { ...node.attrs, fit: null, height: null } // back to natural sizing
        : { ...node.attrs, fit: "cover", width: THUMB, height: THUMB };
      tr.setNodeMarkup(pos, undefined, attrs);
    });
    editor.view.dispatch(tr);
  };

  const promptVideo = () => {
    const url = window.prompt("Video URL (YouTube, Vimeo, or embed link)");
    if (!url) return;
    chain().insertContent({ type: "iframe", attrs: { src: toEmbedUrl(url.trim()) } }).run();
  };

  // Upload each picked file in turn, inserting it via `insert` as it lands, so a
  // multi-select drops all files in the order they were chosen. One failure is
  // surfaced but doesn't abort the rest.
  const uploadEach = async (files, insert) => {
    let err = "";
    for (const file of files) {
      try {
        const { url } = await uploadMedia(file);
        insert(url, file);
      } catch (e) {
        err = e?.response?.data?.detail || err;
      }
    }
    return err;
  };

  const onPickFile = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = ""; // allow re-picking the same file(s)
    if (!files.length) return;
    setUploadErr("");
    setUploading(true);
    try {
      const err = await uploadEach(files, (url) => chain().setImage({ src: url }).run());
      if (err) setUploadErr(err || "Upload failed — check storage is configured.");
    } finally {
      setUploading(false);
    }
  };

  // Upload raw video files (mp4/webm/mov) — inserts a resizable inline player each.
  const onPickVideo = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setUploadErr("");
    setUploadingVideo(true);
    try {
      const err = await uploadEach(files, (url) =>
        chain().insertContent({ type: "video", attrs: { src: url } }).run()
      );
      if (err) setUploadErr(err || "Upload failed — MP4/WebM/MOV only, max 40 MB.");
    } finally {
      setUploadingVideo(false);
    }
  };

  // Attach documents (PDF, Word, Excel, PowerPoint, CSV, RTF …) — uploads each
  // and inserts a file-attachment card. Cards are inline, so several picked at
  // once line up next to each other.
  const onPickDoc = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setUploadErr("");
    setUploadingDoc(true);
    try {
      const err = await uploadEach(files, (url, file) =>
        chain().insertContent({
          type: "fileAttachment",
          attrs: { href: url, name: file.name, size: humanSize(file.size) },
        }).run()
      );
      if (err)
        setUploadErr(
          err ||
            "Upload failed — PDF, Word, Excel, PowerPoint, CSV or RTF only, max 40 MB."
        );
    } finally {
      setUploadingDoc(false);
    }
  };

  return (
    <div className="rte__toolbar">
      <Group>
        <Btn onClick={() => chain().undo().run()} disabled={!editor.can().undo()} title="Undo" icon="undo" />
        <Btn onClick={() => chain().redo().run()} disabled={!editor.can().redo()} title="Redo" icon="redo" />
      </Group>

      <Divider />

      <Group>
        <select
          className="rte__select"
          value={currentBlock}
          onChange={(e) => setBlock(e.target.value)}
          title="Text style"
        >
          <option value="p">Normal text</option>
          <option value="1">Heading 1</option>
          <option value="2">Heading 2</option>
          <option value="3">Heading 3</option>
        </select>
      </Group>

      <Divider />

      <Group>
        <FontPicker value={currentFont} onChange={setFont} />
        <Btn onClick={() => bumpSize(-1)} title="Decrease font size" icon="sizeDown" />
        <select
          className="rte__select rte__select--size"
          value={String(currentSize)}
          onChange={(e) => setSize(Number(e.target.value))}
          title="Font size"
        >
          {!FONT_SIZES.includes(currentSize) && (
            <option value={String(currentSize)}>{currentSize}</option>
          )}
          {FONT_SIZES.map((s) => (
            <option key={s} value={String(s)}>
              {s}
            </option>
          ))}
        </select>
        <Btn onClick={() => bumpSize(1)} title="Increase font size" icon="sizeUp" />
      </Group>

      <Divider />

      <Group>
        <Btn on={editor.isActive("bold")} onClick={() => chain().toggleBold().run()} title="Bold" icon="bold" />
        <Btn on={editor.isActive("italic")} onClick={() => chain().toggleItalic().run()} title="Italic" icon="italic" />
        <Btn on={editor.isActive("underline")} onClick={() => chain().toggleUnderline().run()} title="Underline" icon="underline" />
        <Btn on={editor.isActive("strike")} onClick={() => chain().toggleStrike().run()} title="Strikethrough" icon="strike" />
        <label className="rte__btn rte__color" title="Text colour">
          <IconGlyph name="textColor" />
          <input
            type="color"
            onChange={(e) => chain().setColor(e.target.value).run()}
            value={editor.getAttributes("textStyle").color || "#123227"}
          />
        </label>
        <Btn
          on={editor.isActive("highlight")}
          onClick={() => chain().toggleHighlight({ color: "#fde68a" }).run()}
          title="Highlight"
          icon="highlight"
        />
        <Btn
          on={painting}
          onClick={copyFormat}
          title={painting ? "Now select the text to paint (Esc to cancel)" : "Copy formatting — then select where to apply it"}
          icon="paint"
        />
      </Group>

      <Divider />

      <Group>
        <Btn on={alignActive("left")} onClick={() => applyAlign("left")} title="Align left" icon="alignLeft" />
        <Btn on={alignActive("center")} onClick={() => applyAlign("center")} title="Align centre" icon="alignCenter" />
        <Btn on={alignActive("right")} onClick={() => applyAlign("right")} title="Align right" icon="alignRight" />
        <Btn on={editor.isActive({ textAlign: "justify" })} onClick={() => chain().setTextAlign("justify").run()} disabled={imageSelected} title="Justify" icon="alignJustify" />
      </Group>

      <Divider />

      <Group>
        <Btn on={editor.isActive("bulletList")} onClick={() => chain().toggleBulletList().run()} title="Bullet list" icon="listBullet" />
        <Btn on={editor.isActive("orderedList")} onClick={() => chain().toggleOrderedList().run()} title="Numbered list" icon="listOrdered" />
        <Btn on={editor.isActive("blockquote")} onClick={() => chain().toggleBlockquote().run()} title="Quote" icon="quote" />
        <Btn on={editor.isActive("codeBlock")} onClick={() => chain().toggleCodeBlock().run()} title="Code block" icon="code" />
        <Btn onClick={() => chain().setHorizontalRule().run()} title="Divider" icon="hr" />
        <Btn
          onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
          title="Insert table"
          icon="table"
        />
      </Group>

      <Divider />

      <Group>
        <div className="rte__link-wrap">
          <Btn on={editor.isActive("link")} onClick={openLinkPicker} title="Add / edit link" icon="link" />
          {linkPickerOpen && (
            <LinkPickerPopover
              editor={editor}
              pageId={pageId}
              onClose={() => setLinkPickerOpen(false)}
            />
          )}
        </div>
        <Btn onClick={() => chain().unsetLink().run()} disabled={!editor.isActive("link")} title="Remove link" icon="unlink" />
        <Btn onClick={() => fileRef.current?.click()} title="Upload image" icon="image" loading={uploading} />
        <Btn onClick={promptImageUrl} title="Image by URL" icon="imageUrl" />
        <Btn onClick={evenThumbnails} title="Even thumbnails (same-size square photos) — click again to revert" icon="grid" />
        <Btn onClick={promptVideo} title="Embed video (YouTube / Vimeo)" icon="video" />
        <Btn onClick={() => videoRef.current?.click()} title="Upload video file" icon="videoFile" loading={uploadingVideo} />
        <Btn onClick={() => docRef.current?.click()} title="Attach document (PDF, Word, Excel, PowerPoint, CSV…)" icon="attach" loading={uploadingDoc} />
        <input ref={fileRef} type="file" accept="image/*" hidden multiple onChange={onPickFile} />
        <input ref={videoRef} type="file" accept="video/*" hidden multiple onChange={onPickVideo} />
        <input
          ref={docRef}
          type="file"
          accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.rtf,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/rtf,text/csv"
          hidden
          multiple
          onChange={onPickDoc}
        />
      </Group>

      <Divider />

      <Group>
        <Btn onClick={() => chain().unsetAllMarks().clearNodes().run()} title="Clear formatting" icon="clear" />
      </Group>

      {/* Contextual table controls — only while the cursor sits inside a table. */}
      {editor.isActive("table") && (
        <>
          <Divider />
          <Group>
            <Btn onClick={() => chain().addColumnBefore().run()} title="Insert column left" icon="colBefore" />
            <Btn onClick={() => chain().addColumnAfter().run()} title="Insert column right" icon="colAfter" />
            <Btn onClick={() => chain().deleteColumn().run()} title="Delete column" icon="colDel" />
            <Btn onClick={() => chain().addRowBefore().run()} title="Insert row above" icon="rowBefore" />
            <Btn onClick={() => chain().addRowAfter().run()} title="Insert row below" icon="rowAfter" />
            <Btn onClick={() => chain().deleteRow().run()} title="Delete row" icon="rowDel" />
            <Btn onClick={() => chain().toggleHeaderRow().run()} title="Toggle header row" icon="headerRow" />
            <Btn onClick={() => chain().mergeOrSplit().run()} title="Merge / split cells" icon="merge" />
            <Btn onClick={() => chain().deleteTable().run()} title="Delete table" icon="tableDel" />
          </Group>
        </>
      )}

      {uploadErr && <span className="rte__uploaderr">{uploadErr}</span>}
    </div>
  );
}

// Searchable font-family dropdown. Shows the current font as a button; opening it
// reveals a filter box and the full list, each option previewed in its own face.
function FontPicker({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const wrapRef = useRef(null);
  const inputRef = useRef(null);

  const current = FONTS.find(([, stack]) => stack === value) || FONTS[0];

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onDocDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDocDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const needle = q.trim().toLowerCase();
  const matches = needle
    ? FONTS.filter(([label]) => label.toLowerCase().includes(needle))
    : FONTS;

  const pick = (stack) => {
    onChange(stack);
    setOpen(false);
    setQ("");
  };

  return (
    <div className="rte__fontpicker" ref={wrapRef}>
      <button
        type="button"
        className="rte__select rte__select--font"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((o) => !o)}
        title="Font"
        style={current[1] ? { fontFamily: current[1] } : undefined}
      >
        {current[0]}
      </button>
      {open && (
        <div className="rte__fontmenu">
          <input
            ref={inputRef}
            className="rte__fontsearch"
            type="text"
            placeholder="Search fonts…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <div className="rte__fontlist">
            {matches.length === 0 && <div className="rte__fontempty">No fonts found</div>}
            {matches.map(([label, stack]) => (
              <button
                key={label}
                type="button"
                className={`rte__fontopt ${stack === value ? "rte__fontopt--on" : ""}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(stack)}
                style={stack ? { fontFamily: stack } : undefined}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── small building blocks ────────────────────────────────────────────────────
const Group = ({ children }) => <div className="rte__group">{children}</div>;
const Divider = () => <span className="rte__divider" aria-hidden />;

function Btn({ on, onClick, title, icon, disabled, loading }) {
  return (
    <button
      type="button"
      className={`rte__btn ${on ? "rte__btn--on" : ""}`}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      disabled={disabled || loading}
      title={title}
      aria-label={title}
    >
      {loading ? <span className="rte__spin" /> : <IconGlyph name={icon} />}
    </button>
  );
}

// ── URL helpers ──────────────────────────────────────────────────────────────
function normalizeUrl(url) {
  const u = url.trim();
  if (/^(https?:|mailto:|tel:|\/)/i.test(u)) return u;
  return `https://${u}`;
}

function toEmbedUrl(url) {
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{11})/);
  if (yt) return `https://www.youtube.com/embed/${yt[1]}`;
  const vimeo = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`;
  return normalizeUrl(url);
}

// ── icons (Feather-style, inline so there's no icon dependency) ──────────────
function IconGlyph({ name }) {
  const p = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  };
  const svg = (children) => (
    <svg viewBox="0 0 24 24" width="17" height="17" {...p}>
      {children}
    </svg>
  );
  switch (name) {
    case "bold":
      return svg(<><path d="M6 4h8a4 4 0 0 1 0 8H6z" /><path d="M6 12h9a4 4 0 0 1 0 8H6z" /></>);
    case "italic":
      return svg(<><line x1="19" y1="4" x2="10" y2="4" /><line x1="14" y1="20" x2="5" y2="20" /><line x1="15" y1="4" x2="9" y2="20" /></>);
    case "underline":
      return svg(<><path d="M6 3v7a6 6 0 0 0 12 0V3" /><line x1="4" y1="21" x2="20" y2="21" /></>);
    case "strike":
      return svg(<><line x1="4" y1="12" x2="20" y2="12" /><path d="M7 7a4 3 0 0 1 4-3h3" /><path d="M9 16a4 3 0 0 0 4 4h1a4 3 0 0 0 1-6" /></>);
    case "alignLeft":
      return svg(<><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="15" y2="12" /><line x1="3" y1="18" x2="18" y2="18" /></>);
    case "alignCenter":
      return svg(<><line x1="3" y1="6" x2="21" y2="6" /><line x1="6" y1="12" x2="18" y2="12" /><line x1="5" y1="18" x2="19" y2="18" /></>);
    case "alignRight":
      return svg(<><line x1="3" y1="6" x2="21" y2="6" /><line x1="9" y1="12" x2="21" y2="12" /><line x1="6" y1="18" x2="21" y2="18" /></>);
    case "alignJustify":
      return svg(<><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" /></>);
    case "listBullet":
      return svg(<><line x1="9" y1="6" x2="21" y2="6" /><line x1="9" y1="12" x2="21" y2="12" /><line x1="9" y1="18" x2="21" y2="18" /><circle cx="4" cy="6" r="1" /><circle cx="4" cy="12" r="1" /><circle cx="4" cy="18" r="1" /></>);
    case "listOrdered":
      return svg(<><line x1="10" y1="6" x2="21" y2="6" /><line x1="10" y1="12" x2="21" y2="12" /><line x1="10" y1="18" x2="21" y2="18" /><path d="M4 4h1v4" /><path d="M4 8h2" /><path d="M4 14h2l-2 3h2" /></>);
    case "quote":
      return svg(<><path d="M7 7H4a1 1 0 0 0-1 1v3a1 1 0 0 0 1 1h2v1a2 2 0 0 1-2 2" /><path d="M15 7h-3a1 1 0 0 0-1 1v3a1 1 0 0 0 1 1h2v1a2 2 0 0 1-2 2" /></>);
    case "code":
      return svg(<><polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" /></>);
    case "hr":
      return svg(<line x1="3" y1="12" x2="21" y2="12" />);
    case "link":
      return svg(<><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></>);
    case "unlink":
      return svg(<><path d="M15 7h2a5 5 0 0 1 4 8" /><path d="M9 17H7A5 5 0 0 1 7 7" /><line x1="3" y1="3" x2="21" y2="21" /></>);
    case "image":
      return svg(<><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></>);
    case "imageUrl":
      return svg(<><rect x="3" y="4" width="18" height="14" rx="2" /><circle cx="8" cy="9" r="1.3" /><polyline points="21 14 16 9 6 18" /><line x1="14" y1="21" x2="21" y2="21" /></>);
    case "grid":
      return svg(<><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>);
    case "video":
      return svg(<><polygon points="23 7 16 12 23 17 23 7" /><rect x="1" y="5" width="15" height="14" rx="2" /></>);
    case "videoFile":
      return svg(<><polygon points="23 7 16 12 23 17 23 7" /><rect x="1" y="5" width="15" height="14" rx="2" /><path d="M8.5 15.5V9" /><path d="M6 11.5 8.5 9l2.5 2.5" /></>);
    case "attach":
      return svg(<path d="M21.44 11.05l-9.19 9.19a5 5 0 0 1-7.07-7.07l9.19-9.19a3.5 3.5 0 0 1 4.95 4.95l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />);
    case "undo":
      return svg(<><polyline points="1 4 1 10 7 10" /><path d="M3.5 15a9 9 0 1 0 2.1-9.4L1 10" /></>);
    case "redo":
      return svg(<><polyline points="23 4 23 10 17 10" /><path d="M20.5 15a9 9 0 1 1-2.1-9.4L23 10" /></>);
    case "textColor":
      return svg(<><path d="M6 18L11 6l5 12" /><line x1="8" y1="14" x2="14" y2="14" /></>);
    case "highlight":
      return svg(<><path d="M9 11l-4 4v3h3l4-4" /><path d="M13 7l4 4" /><path d="M16 4l4 4-7 7-4-4z" /></>);
    case "paint":
      // Format painter (Word-style "copy formatting" brush).
      return svg(<><rect x="4" y="3" width="16" height="6" rx="1" /><path d="M8 9v3h9v3" /><rect x="10" y="15" width="4" height="6" rx="1" /></>);
    case "sizeUp":
      return svg(<><path d="M3 18L8 6l5 12" /><path d="M4.7 14h6.6" /><path d="M18 8v9M14.5 11.5L18 8l3.5 3.5" /></>);
    case "sizeDown":
      return svg(<><path d="M3 18L8 6l5 12" /><path d="M4.7 14h6.6" /><path d="M18 17V8M14.5 13.5L18 17l3.5-3.5" /></>);
    case "clear":
      return svg(<><path d="M5 5l14 14" /><path d="M7 4h10l-1 5" /><path d="M10 20h6" /></>);
    case "table":
      return svg(<><rect x="3" y="4" width="18" height="16" rx="1.5" /><line x1="3" y1="10" x2="21" y2="10" /><line x1="3" y1="15" x2="21" y2="15" /><line x1="9" y1="4" x2="9" y2="20" /><line x1="15" y1="4" x2="15" y2="20" /></>);
    case "colBefore":
      return svg(<><rect x="10" y="4" width="11" height="16" rx="1.5" /><line x1="15.5" y1="4" x2="15.5" y2="20" /><line x1="5" y1="12" x2="5" y2="12" /><path d="M5 9v6M2 12h6" /></>);
    case "colAfter":
      return svg(<><rect x="3" y="4" width="11" height="16" rx="1.5" /><line x1="8.5" y1="4" x2="8.5" y2="20" /><path d="M19 9v6M16 12h6" /></>);
    case "colDel":
      return svg(<><rect x="7" y="4" width="10" height="16" rx="1.5" /><line x1="12" y1="4" x2="12" y2="20" /><path d="M9.5 22l5-5M14.5 22l-5-5" /></>);
    case "rowBefore":
      return svg(<><rect x="4" y="10" width="16" height="11" rx="1.5" /><line x1="4" y1="15.5" x2="20" y2="15.5" /><path d="M9 5h6M12 2v6" /></>);
    case "rowAfter":
      return svg(<><rect x="4" y="3" width="16" height="11" rx="1.5" /><line x1="4" y1="8.5" x2="20" y2="8.5" /><path d="M9 19h6M12 16v6" /></>);
    case "rowDel":
      return svg(<><rect x="4" y="7" width="16" height="10" rx="1.5" /><line x1="4" y1="12" x2="20" y2="12" /><path d="M2 20l5-5M7 20l-5-5" transform="translate(15 0)" /></>);
    case "headerRow":
      return svg(<><rect x="3" y="4" width="18" height="16" rx="1.5" /><path d="M3 9h18" /><rect x="3" y="4" width="18" height="5" fill="currentColor" opacity="0.25" stroke="none" /><line x1="9" y1="9" x2="9" y2="20" /><line x1="15" y1="9" x2="15" y2="20" /></>);
    case "merge":
      return svg(<><rect x="3" y="5" width="18" height="14" rx="1.5" /><path d="M8 9l-3 3 3 3M16 9l3 3-3 3" /></>);
    case "tableDel":
      return svg(<><rect x="3" y="4" width="18" height="16" rx="1.5" /><line x1="3" y1="10" x2="21" y2="10" /><line x1="9" y1="4" x2="9" y2="20" /><path d="M14 14l5 5M19 14l-5 5" /></>);
    default:
      return null;
  }
}
