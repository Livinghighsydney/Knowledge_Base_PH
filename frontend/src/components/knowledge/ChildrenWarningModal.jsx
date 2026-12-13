import { createPortal } from "react-dom";
import Button from "../ui/Button.jsx";

// Shown before archiving or deleting a parent page that has sub-pages.
// Gives the user two choices: keep sub-pages (promote them to root) or cascade.
//
// Props:
//   action    "archive" | "delete"
//   children  [{id, title}] list of sub-pages
//   busy      true while the chosen action is in-flight
//   onKeep    called when user picks "Keep sub-pages"
//   onCascade called when user picks "Archive/Delete all"
//   onCancel  called to dismiss without acting
export default function ChildrenWarningModal({ action, children, busy, onKeep, onCascade, onCancel }) {
  const verb = action === "archive" ? "Archive" : "Delete";

  return createPortal(
    <div className="modal-overlay" onMouseDown={onCancel}>
      <div className="modal modal--danger" onMouseDown={(e) => e.stopPropagation()}>
        <button className="modal__close" onClick={onCancel} aria-label="Close">×</button>

        <p className="eyebrow modal__kicker modal__kicker--danger">Sub-pages found</p>
        <h3 className="modal__title">
          This page has {children.length} sub-page{children.length !== 1 ? "s" : ""}
        </h3>

        <ul className="modal__sub" style={{ margin: "12px 0 16px", paddingLeft: 18 }}>
          {children.map((c) => (
            <li key={c.id} style={{ marginBottom: 4 }}>{c.title}</li>
          ))}
        </ul>

        <p style={{ fontSize: 14, color: "var(--text-2)", marginBottom: 4 }}>
          What should happen to these sub-pages?
        </p>

        <div className="modal__actions" style={{ flexDirection: "column", gap: 8, alignItems: "stretch" }}>
          <Button variant="ghost" onClick={onKeep} disabled={busy} loading={busy}>
            Keep sub-pages — promote them to standalone pages
          </Button>
          <Button variant="danger" onClick={onCascade} disabled={busy} loading={busy}>
            {verb} all — including the {children.length} sub-page{children.length !== 1 ? "s" : ""}
          </Button>
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
