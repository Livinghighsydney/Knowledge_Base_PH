import { useState } from "react";
import { createPortal } from "react-dom";

import { deleteDepartment, updateDepartment } from "../../api/departments.js";
import { TEAMS, departmentLabel } from "../../constants/departments.js";
import { MODULE_ICON_KEYS, ModuleIcon } from "../../constants/moduleIcons.jsx";
import Button from "../ui/Button.jsx";
import TextField from "../ui/TextField.jsx";
import CardMergeField from "./CardMergeField.jsx";

// Admin edit for a single department tile. Departments are a fixed enum, so
// there is no "create" here — only editing how an existing department presents
// (label, icon), who may open it (staff_access / allowed_teams) and whether it
// shows at all (hidden = the "delete" a manager sees; the enum value is kept so
// team membership and existing documents stay intact).
export default function DepartmentModal({ dept, defaultLabel, defaultIcon, onClose, onSaved }) {
  const value = dept.value;
  const [label, setLabel] = useState(dept.label || defaultLabel || "");
  const [icon, setIcon] = useState(dept.icon || defaultIcon || "folder");
  const [staffAccess, setStaffAccess] = useState(dept.staff_access ?? true);
  const [teams, setTeams] = useState(dept.allowed_teams || []);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const toggleTeam = (t) =>
    setTeams((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));

  async function save() {
    setSaving(true);
    setError("");
    const trimmed = label.trim();
    const payload = {
      // Clear back to the code default when the label matches it, so the
      // built-in name keeps flowing through instead of being frozen.
      label: trimmed && trimmed !== (defaultLabel || "") ? trimmed : "",
      icon,
      staff_access: staffAccess,
      allowed_teams: staffAccess ? teams : [],
    };
    try {
      await updateDepartment(value, payload);
      onSaved?.();
    } catch (err) {
      setError(err?.response?.data?.detail || "Could not save this department.");
      setSaving(false);
    }
  }

  async function remove() {
    if (
      !window.confirm(
        `Remove the “${label || departmentLabel(value)}” tile? Its card comes off the grid for ` +
          `everyone and this can’t be undone from the app. To keep its documents accessible, ` +
          `use “Merge into another card” instead.`
      )
    )
      return;
    setDeleting(true);
    setError("");
    try {
      await deleteDepartment(value);
      onSaved?.();
    } catch (err) {
      setError(err?.response?.data?.detail || "Could not remove this department.");
      setDeleting(false);
    }
  }

  return createPortal(
    <div className="modal-overlay" onMouseDown={onClose}>
      <div className="modal modal--wide" onMouseDown={(e) => e.stopPropagation()}>
        <button className="modal__close" onClick={onClose} aria-label="Close">×</button>
        <p className="eyebrow modal__kicker">Edit department</p>
        <h3 className="modal__title">
          <span className="mm-title-icon"><ModuleIcon icon={icon} size={22} /></span>
          {label || departmentLabel(value)}
        </h3>
        <p className="modal__sub">
          A department is a fixed team in Living High, so it can’t be renamed away
          — but you can change how its tile looks, who can open it, remove its tile
          from the grid, or merge it into another card. Pages keep their own access.
        </p>

        <TextField
          id="dept-label"
          label="Name"
          placeholder={defaultLabel || "Department name"}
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
          <span className="field__label">Who can open this department</span>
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
              Also grant these teams <span className="field__hint">(optional — on top of members of this department)</span>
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

        <CardMergeField
          self={{ kind: "department", ref: value, label: label || departmentLabel(value), icon }}
          onMerged={onSaved}
        />

        {error && <p className="login__error">{error}</p>}

        <div className="modal__actions">
          <button className="pe-delete" onClick={remove} disabled={deleting}>
            {deleting ? "Removing…" : "Remove tile"}
          </button>
          <div className="modal__actions__right">
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button onClick={save} loading={saving}>Save department</Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
