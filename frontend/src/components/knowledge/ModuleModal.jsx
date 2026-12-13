import { useState } from "react";
import { createPortal } from "react-dom";

import { createModule, deleteModule, updateModule } from "../../api/modules.js";
import { TEAMS } from "../../constants/departments.js";
import { MODULE_ICON_KEYS, ModuleIcon } from "../../constants/moduleIcons.jsx";
import Button from "../ui/Button.jsx";
import TextField from "../ui/TextField.jsx";
import CardMergeField from "./CardMergeField.jsx";

// Admin create/edit/remove for a knowledge-base module. Built-ins keep their
// slug and structural grouping but their label/icon/access can be edited.
// Removing (or merging) a module takes its card off the grid for everyone —
// there is no restore.
export default function ModuleModal({ module, onClose, onSaved }) {
  const editing = Boolean(module);
  const builtin = Boolean(module?.is_builtin);
  const docCount = module?.page_count ?? 0;

  const [label, setLabel] = useState(module?.label || "");
  const [icon, setIcon] = useState(module?.icon || "folder");
  const [staffAccess, setStaffAccess] = useState(module?.staff_access ?? true);
  const [teams, setTeams] = useState(module?.allowed_teams || []);
  const [hidden, setHidden] = useState(module?.hidden ?? false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const toggleTeam = (t) =>
    setTeams((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));

  async function save() {
    if (!label.trim()) return setError("Give the module a name.");
    setSaving(true);
    setError("");
    const payload = {
      label: label.trim(),
      icon,
      staff_access: staffAccess,
      allowed_teams: staffAccess ? teams : [],
      hidden,
    };
    try {
      if (editing) await updateModule(module.id, payload);
      else await createModule(payload);
      onSaved?.();
    } catch (err) {
      setError(err?.response?.data?.detail || "Could not save the module.");
      setSaving(false);
    }
  }

  async function remove() {
    const warn =
      docCount > 0
        ? `“${module.label}” still has ${docCount} document${docCount === 1 ? "" : "s"}. ` +
          `Removing the card takes them off the grid for everyone and can’t be undone from the app — ` +
          `if you want to keep them, use “Merge into another card” instead.\n\nRemove anyway?`
        : `Remove the “${module.label}” module? Its card comes off the grid for everyone and this can’t be undone from the app.`;
    if (!window.confirm(warn)) return;
    setDeleting(true);
    setError("");
    try {
      await deleteModule(module.id);
      onSaved?.();
    } catch (err) {
      setError(err?.response?.data?.detail || "Could not remove the module.");
      setDeleting(false);
    }
  }

  return createPortal(
    <div className="modal-overlay" onMouseDown={onClose}>
      <div className="modal modal--wide" onMouseDown={(e) => e.stopPropagation()}>
        <button className="modal__close" onClick={onClose} aria-label="Close">×</button>
        <p className="eyebrow modal__kicker">{editing ? "Edit module" : "New module"}</p>
        <h3 className="modal__title">
          <span className="mm-title-icon"><ModuleIcon icon={icon} size={22} /></span>
          {label || "Untitled module"}
        </h3>
        <p className="modal__sub">
          A module is a top-level section of the knowledge base. Choose who can open
          it — pages inside still carry their own access for the chatbot.
          {builtin && " This is a built-in module: its name, icon and access can be changed. Removing it takes its card off the grid."}
        </p>

        <TextField
          id="module-label"
          label="Name"
          placeholder="e.g. Training, Onboarding, Vendors…"
          value={label}
          onChange={(e) => {
            setLabel(e.target.value);
            setError("");
          }}
        />

        <div className="field">
          <span className="field__label">Icon</span>
          <div className="mm-icons">
            {MODULE_ICON_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                className={`mm-icon ${icon === key ? "mm-icon--on" : ""}`}
                onClick={() => setIcon(key)}
                title={key}
                aria-label={key}
                aria-pressed={icon === key}
              >
                <ModuleIcon icon={key} size={20} />
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="field__label">Who can open this module</span>
          <div className="mm-access">
            <label className={`mm-toggle ${staffAccess ? "mm-toggle--on" : ""}`}>
              <input
                type="checkbox"
                checked={staffAccess}
                onChange={(e) => setStaffAccess(e.target.checked)}
              />
              <span>
                <strong>Staff can access</strong>
                <small>Managers (GM &amp; Admin) always can. Turn off to make it managers-only.</small>
              </span>
            </label>
          </div>
        </div>

        {staffAccess && (
          <div className="field">
            <span className="field__label">
              Limit to teams <span className="field__hint">(optional — leave empty for all staff)</span>
            </span>
            <div className="team-picker">
              {TEAMS.map((t) => (
                <label key={t.value} className={`team-chip ${teams.includes(t.value) ? "team-chip--on" : ""}`}>
                  <input
                    type="checkbox"
                    checked={teams.includes(t.value)}
                    onChange={() => toggleTeam(t.value)}
                  />
                  {t.label}
                </label>
              ))}
            </div>
          </div>
        )}

        <label className={`mm-toggle mm-toggle--row ${hidden ? "mm-toggle--on" : ""}`}>
          <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
          <span>
            <strong>Hide from global search</strong>
            <small>The card still shows, but its pages stay out of the default search (like Archive).</small>
          </span>
        </label>

        {editing && (
          <CardMergeField
            self={{ kind: "module", ref: module.slug, label: module.label, icon }}
            onMerged={onSaved}
          />
        )}

        {error && <p className="login__error">{error}</p>}

        <div className="modal__actions">
          {editing ? (
            <button className="pe-delete" onClick={remove} disabled={deleting}>
              {deleting ? "Removing…" : "Remove module"}
            </button>
          ) : (
            <span />
          )}
          <div className="modal__actions__right">
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button onClick={save} loading={saving}>
              {editing ? "Save module" : "Create module"}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
