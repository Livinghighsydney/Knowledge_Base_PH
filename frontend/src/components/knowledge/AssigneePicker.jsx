import { useEffect, useMemo, useState } from "react";

import { listUsers } from "../../api/users.js";
import { departmentLabel } from "../../constants/departments.js";
import Avatar from "../ui/Avatar.jsx";

// Roles that already have access to everything — assigning them is meaningless
// (and roles can't be overridden), so they're never offered in the picker.
const MANAGER_ROLES = ["admin", "gm", "super_admin"];

// Cross-team viewing grants — mirror of the backend TEAM_EXTRA_VIEWABLE
// (the Accounting team can also see Leadership).
const TEAM_EXTRA_VIEWABLE = { accounting: ["leadership"] };

// Managers-only control for per-document assignment. An assigned person can
// access this one document regardless of the section/department rules (an
// absolute grant), at the chosen level: View (read) or Edit.
//
// Only shown when access is Team-only or Locked (for Everyone the doc is
// already global, so there's nothing to grant). `value` is a list of
// { user_id, level, display_name?, email?, avatar_url? }.
export default function AssigneePicker({ value = [], onChange, disabled, visibility, department }) {
  const [users, setUsers] = useState([]);
  const [adding, setAdding] = useState("");

  useEffect(() => {
    listUsers().then(setUsers).catch(() => setUsers([]));
  }, []);

  const userById = useMemo(
    () => Object.fromEntries(users.map((u) => [u.id, u])),
    [users]
  );
  const assignedIds = new Set(value.map((a) => a.user_id));
  // For a Team-only doc, members of the owning team (incl. cross-team grants
  // like Accounting→Leadership) can already see & edit it — so don't offer them;
  // only people OUTSIDE the team are worth assigning.
  const alreadyHasTeamAccess = (u) => {
    if (visibility !== "team" || !department) return false;
    const teams = u.teams || [];
    if (teams.includes(department)) return true;
    return teams.some((t) => (TEAM_EXTRA_VIEWABLE[t] || []).includes(department));
  };
  // Only staff (non-manager roles) who don't already have access are assignable.
  const options = users.filter(
    (u) =>
      !assignedIds.has(u.id) &&
      !MANAGER_ROLES.includes(u.role) &&
      !alreadyHasTeamAccess(u)
  );

  const isLocked = visibility === "restricted";
  const teamName = department ? departmentLabel(department) : null;
  const contextHint = isLocked
    ? "Give specific people access besides Admins & GMs."
    : `Give specific people access besides the ${teamName ? `${teamName} team` : "owning team"}.`;
  const emptyHint = isLocked
    ? "No one assigned yet — only Admins & GMs can see this."
    : `No one assigned yet — only the ${teamName ? `${teamName} team` : "owning team"} & managers can see this.`;

  const add = (raw) => {
    const u = userById[Number(raw)];
    if (!u) return;
    onChange([
      ...value,
      {
        user_id: u.id,
        level: "view",
        display_name: u.display_name,
        email: u.email,
        avatar_url: u.avatar_url,
      },
    ]);
    setAdding("");
  };
  const setLevel = (id, level) =>
    onChange(value.map((a) => (a.user_id === id ? { ...a, level } : a)));
  const remove = (id) => onChange(value.filter((a) => a.user_id !== id));

  return (
    <div className="field assignees" data-tour="pe-assignees">
      <span className="field__label">
        Assign to specific people
        <span className="field__hint"> — {contextHint}</span>
      </span>

      {value.length > 0 && (
        <ul className="assignees__list">
          {value.map((a) => {
            const u = userById[a.user_id];
            const name = a.display_name || u?.display_name || u?.email || `User ${a.user_id}`;
            const email = a.email || u?.email;
            return (
              <li key={a.user_id} className="assignee">
                <Avatar src={a.avatar_url || u?.avatar_url} name={name} email={email} size={30} />
                <span className="assignee__id">
                  <span className="assignee__name">{name}</span>
                  {email && email !== name && <span className="assignee__email">{email}</span>}
                </span>
                <div className="assignee__level" role="radiogroup" aria-label={`Access for ${name}`}>
                  <button
                    type="button"
                    className={`assignee__lvl ${a.level === "view" ? "is-on" : ""}`}
                    onClick={() => setLevel(a.user_id, "view")}
                    disabled={disabled}
                    aria-pressed={a.level === "view"}
                  >
                    View
                  </button>
                  <button
                    type="button"
                    className={`assignee__lvl ${a.level === "edit" ? "is-on" : ""}`}
                    onClick={() => setLevel(a.user_id, "edit")}
                    disabled={disabled}
                    aria-pressed={a.level === "edit"}
                  >
                    Edit
                  </button>
                </div>
                <button
                  type="button"
                  className="assignee__remove"
                  onClick={() => remove(a.user_id)}
                  disabled={disabled}
                  aria-label={`Remove ${name}`}
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {!disabled && (
        <select
          className="field__input assignees__add"
          value={adding}
          onChange={(e) => add(e.target.value)}
        >
          <option value="">
            {options.length ? "+ Assign a staff member…" : "No other staff to assign"}
          </option>
          {options.map((u) => (
            <option key={u.id} value={u.id}>
              {u.display_name} ({u.email})
            </option>
          ))}
        </select>
      )}

      {value.length === 0 && <p className="field__hint">{emptyHint}</p>}
    </div>
  );
}
