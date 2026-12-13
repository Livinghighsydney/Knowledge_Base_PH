// Human-facing labels + colour tone for audit actions, plus a small diff helper.

// tone → drives the badge colour class `.audit-badge--<tone>`.
export const ACTION_META = {
  invite: { label: "Invited user", tone: "blue" },
  accept_invite: { label: "Accepted invite", tone: "green" },
  change_role: { label: "Changed role", tone: "amber" },
  set_teams: { label: "Updated teams", tone: "amber" },
  delete_user: { label: "Deleted user", tone: "red" },
  update_profile: { label: "Updated profile", tone: "blue" },
  change_password: { label: "Changed password", tone: "amber" },
  create: { label: "Created page", tone: "green" },
  update: { label: "Updated page", tone: "blue" },
  delete: { label: "Deleted page", tone: "red" },
  migrate: { label: "Migrated page", tone: "violet" },
  reformat: { label: "Reformatted page", tone: "violet" },
};

export const actionMeta = (action) =>
  ACTION_META[action] || { label: prettify(action), tone: "slate" };

// The distinct actions offered in the filter dropdown.
export const ACTION_OPTIONS = Object.keys(ACTION_META);

export const ENTITY_OPTIONS = [
  { value: "user", label: "User" },
  { value: "page", label: "Page" },
];

export const entityLabel = (t) =>
  ({ user: "User", page: "Page" }[t] || prettify(t));

function prettify(s = "") {
  return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

// Format a stored value for display in the diff.
function fmt(v) {
  if (v === null || v === undefined || v === "") return "—";
  if (Array.isArray(v)) return v.length ? v.join(", ") : "—";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

/**
 * Compute a field-level diff between before/after JSON blobs.
 * Returns [{ field, from, to, kind }] where kind is added|removed|changed.
 * - create (before null): every after field shown as `added`
 * - delete (after null): every before field shown as `removed`
 */
export function diffFields(before, after) {
  const b = before || {};
  const a = after || {};
  const keys = Array.from(new Set([...Object.keys(b), ...Object.keys(a)]));
  const rows = [];
  for (const field of keys) {
    const from = b[field];
    const to = a[field];
    const same = JSON.stringify(from) === JSON.stringify(to);
    if (same) continue;
    let kind = "changed";
    if (!(field in b)) kind = "added";
    else if (!(field in a)) kind = "removed";
    rows.push({ field: prettify(field), from: fmt(from), to: fmt(to), kind });
  }
  return rows;
}
