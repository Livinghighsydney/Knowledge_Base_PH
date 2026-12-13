import { useState, useRef, useEffect } from "react";

const STYLES = [
  {
    id: "tiles",
    label: "Tiles",
    desc: "2-column card grid",
    thumb: (
      <svg viewBox="0 0 40 28" width="40" height="28" fill="currentColor">
        <rect x="0" y="0" width="18" height="12" rx="2" />
        <rect x="22" y="0" width="18" height="12" rx="2" />
        <rect x="0" y="16" width="18" height="12" rx="2" />
        <rect x="22" y="16" width="18" height="12" rx="2" />
      </svg>
    ),
  },
  {
    id: "card",
    label: "Card",
    desc: "Title + type badge",
    thumb: (
      <svg viewBox="0 0 40 28" width="40" height="28" fill="currentColor">
        <rect x="0" y="0" width="18" height="13" rx="2" />
        <rect x="1" y="8" width="8" height="3" rx="1" opacity="0.35" />
        <rect x="22" y="0" width="18" height="13" rx="2" />
        <rect x="23" y="8" width="8" height="3" rx="1" opacity="0.35" />
        <rect x="0" y="15" width="18" height="13" rx="2" />
        <rect x="1" y="23" width="8" height="3" rx="1" opacity="0.35" />
        <rect x="22" y="15" width="18" height="13" rx="2" />
        <rect x="23" y="23" width="8" height="3" rx="1" opacity="0.35" />
      </svg>
    ),
  },
  {
    id: "compact",
    label: "Compact",
    desc: "Dense card grid",
    thumb: (
      <svg viewBox="0 0 40 28" width="40" height="28" fill="currentColor">
        <rect x="0" y="0" width="18" height="7" rx="1.5" />
        <rect x="22" y="0" width="18" height="7" rx="1.5" />
        <rect x="0" y="10" width="18" height="7" rx="1.5" />
        <rect x="22" y="10" width="18" height="7" rx="1.5" />
        <rect x="0" y="20" width="18" height="7" rx="1.5" />
        <rect x="22" y="20" width="18" height="7" rx="1.5" />
      </svg>
    ),
  },
  {
    id: "list",
    label: "List",
    desc: "Single-column rows",
    thumb: (
      <svg viewBox="0 0 40 28" width="40" height="28" fill="currentColor">
        <rect x="0" y="0" width="40" height="5" rx="1.5" />
        <rect x="0" y="8" width="40" height="5" rx="1.5" />
        <rect x="0" y="16" width="40" height="5" rx="1.5" />
        <rect x="0" y="24" width="34" height="5" rx="1.5" opacity="0.45" />
      </svg>
    ),
  },
  {
    id: "table",
    label: "Table",
    desc: "Columns with metadata",
    thumb: (
      <svg viewBox="0 0 40 28" width="40" height="28" fill="currentColor">
        <rect x="0" y="0" width="40" height="7" rx="2" opacity="0.8" />
        <rect x="0" y="10" width="40" height="4" rx="1" opacity="0.25" />
        <rect x="0" y="17" width="40" height="4" rx="1" opacity="0.25" />
        <rect x="0" y="24" width="40" height="4" rx="1" opacity="0.25" />
        <line x1="25" y1="0" x2="25" y2="28" stroke="currentColor" strokeWidth="0.75" opacity="0.3" />
        <line x1="33" y1="0" x2="33" y2="28" stroke="currentColor" strokeWidth="0.75" opacity="0.3" />
      </svg>
    ),
  },
  {
    id: "dense",
    label: "Dense",
    desc: "Ultra-compact rows",
    thumb: (
      <svg viewBox="0 0 40 28" width="40" height="28" fill="currentColor">
        <rect x="0" y="0"  width="40" height="2.5" rx="1" />
        <rect x="0" y="5"  width="36" height="2.5" rx="1" />
        <rect x="0" y="10" width="40" height="2.5" rx="1" />
        <rect x="0" y="15" width="32" height="2.5" rx="1" />
        <rect x="0" y="20" width="40" height="2.5" rx="1" />
        <rect x="0" y="25" width="38" height="2.5" rx="1" />
      </svg>
    ),
  },
  {
    id: "column",
    label: "Column",
    desc: "Browse + preview pane",
    thumb: (
      <svg viewBox="0 0 40 28" width="40" height="28" fill="currentColor">
        <rect x="0" y="0" width="11" height="28" rx="2" opacity="0.7" />
        <rect x="2" y="5"  width="7" height="1.5" rx="0.5" fill="white" opacity="0.8" />
        <rect x="2" y="10" width="7" height="1.5" rx="0.5" fill="white" opacity="0.6" />
        <rect x="2" y="15" width="7" height="1.5" rx="0.5" fill="white" opacity="0.6" />
        <rect x="2" y="20" width="5" height="1.5" rx="0.5" fill="white" opacity="0.4" />
        <rect x="14" y="0" width="26" height="28" rx="2" opacity="0.2" />
        <rect x="16" y="5"  width="18" height="3"   rx="1"   opacity="0.6" />
        <rect x="16" y="12" width="10" height="2"   rx="1"   opacity="0.35" />
        <rect x="16" y="16" width="7"  height="2"   rx="1"   opacity="0.35" />
        <rect x="16" y="22" width="12" height="4"   rx="1.5" opacity="0.65" />
      </svg>
    ),
  },
];

function LayoutIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <rect x="1" y="1" width="6" height="6" rx="1.5" />
      <rect x="9" y="1" width="6" height="6" rx="1.5" />
      <rect x="1" y="9" width="6" height="6" rx="1.5" />
      <rect x="9" y="9" width="6" height="6" rx="1.5" />
    </svg>
  );
}

export default function StylePicker({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const current = STYLES.find((s) => s.id === value) || STYLES[0];

  return (
    <div className="style-picker" ref={ref}>
      <button
        className={`btn btn--ghost style-picker__trigger${open ? " style-picker__trigger--open" : ""}`}
        onClick={() => setOpen((o) => !o)}
        title="Preview document layout styles (admin only)"
      >
        <LayoutIcon />
        <span>Layout</span>
        <span className="style-picker__cur">{current.label}</span>
      </button>
      {open && (
        <div className="style-picker__panel">
          <p className="style-picker__hint">Admin preview · changes are local to your browser</p>
          <div className="style-picker__grid">
            {STYLES.map((s) => (
              <button
                key={s.id}
                className={`style-picker__opt${value === s.id ? " style-picker__opt--active" : ""}`}
                onClick={() => { onChange(s.id); setOpen(false); }}
              >
                <span className="style-picker__opt-thumb">{s.thumb}</span>
                <span className="style-picker__opt-label">{s.label}</span>
                <span className="style-picker__opt-desc">{s.desc}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
