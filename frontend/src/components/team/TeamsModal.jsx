import { useState } from "react";
import { createPortal } from "react-dom";

import { setUserTeams } from "../../api/users.js";
import { TEAMS } from "../../constants/departments.js";
import Button from "../ui/Button.jsx";

// GM/Admin edits which teams a user belongs to (controls team-doc access).
export default function TeamsModal({ user, onClose, onSaved }) {
  const [teams, setTeams] = useState(user.teams || []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const toggle = (t) =>
    setTeams((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));

  async function save() {
    setSaving(true);
    setError("");
    try {
      const updated = await setUserTeams(user.id, teams);
      onSaved?.(updated);
      onClose();
    } catch {
      setError("Could not update teams.");
      setSaving(false);
    }
  }

  return createPortal(
    <div className="modal-overlay" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <button className="modal__close" onClick={onClose} aria-label="Close">×</button>
        <p className="eyebrow modal__kicker">Team access</p>
        <h3 className="modal__title">{user.email}</h3>
        <p className="modal__sub">
          Choose which teams this member belongs to. They'll see documents scoped to
          these teams; admins & GMs always see everything.
        </p>

        <div className="team-picker">
          {TEAMS.map((t) => (
            <label key={t.value} className={`team-chip ${teams.includes(t.value) ? "team-chip--on" : ""}`}>
              <input
                type="checkbox"
                checked={teams.includes(t.value)}
                onChange={() => toggle(t.value)}
              />
              {t.label}
            </label>
          ))}
        </div>

        {error && <p className="login__error">{error}</p>}

        <div className="modal__actions modal__actions--end">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} loading={saving}>Save teams</Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
