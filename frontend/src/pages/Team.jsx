import { useEffect, useMemo, useState } from "react";

import { changeUserRole, listUsers, resendInvite } from "../api/users.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useOnboarding } from "../onboarding/OnboardingContext.jsx";
import { DEMO_TEAM } from "../onboarding/demoData.js";
import RoleBadge from "../components/ui/RoleBadge.jsx";
import StatusDot from "../components/ui/StatusDot.jsx";
import Button from "../components/ui/Button.jsx";
import Avatar from "../components/ui/Avatar.jsx";
import InviteModal from "../components/team/InviteModal.jsx";
import TeamsModal from "../components/team/TeamsModal.jsx";
import DeleteUserModal from "../components/team/DeleteUserModal.jsx";
import ResendResultModal from "../components/team/ResendResultModal.jsx";
import { departmentLabel } from "../constants/departments.js";

const isAdmin = (role) => role === "admin" || role === "super_admin";
const isManager = (role) => role === "gm" || role === "admin" || role === "super_admin";
const ASSIGNABLE = [
  { value: "staff", label: "Staff" },
  { value: "gm", label: "GM" },
  { value: "admin", label: "Admin" },
];

const ROLE_GROUPS = [
  { key: "admins", label: "Admins",           roles: ["super_admin", "admin"] },
  { key: "gm",     label: "General Managers", roles: ["gm"] },
  { key: "staff",  label: "Staff",            roles: ["staff"] },
];

function MemberRow({ u, i, user, manager, canEditRole, canDelete, resending,
                     onChangeRole, onResend, setEditTeams, setDeleteTarget }) {
  return (
    <div className="table__row" key={u.id} style={{ animationDelay: `${Math.min(i, 14) * 0.035}s` }}>
      <span className="table__member">
        <Avatar src={u.avatar_url} name={u.display_name || u.full_name} email={u.email} size={38} />
        <span className="table__memberinfo">
          <span className="table__email">{u.display_name || u.email}</span>
          {u.display_name && u.display_name !== u.email && (
            <span className="table__submeta">{u.email}</span>
          )}
          <span className="team-tags">
            {(u.teams || []).map((t) => (
              <span key={t} className="team-tag">{departmentLabel(t)}</span>
            ))}
            {(!u.teams || u.teams.length === 0) && (
              <span className="team-tags__none">
                {isManager(u.role) ? "All teams (manager)" : "No teams"}
              </span>
            )}
            {manager && (
              <button className="team-tags__edit" onClick={() => setEditTeams(u)}>Edit</button>
            )}
          </span>
        </span>
      </span>
      <span>
        {canEditRole(u) ? (
          <select
            className="role-select"
            value={u.role}
            onChange={(e) => onChangeRole(u.id, e.target.value)}
          >
            {ASSIGNABLE.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        ) : (
          <RoleBadge role={u.role} />
        )}
      </span>
      <span><StatusDot active={u.is_active} /></span>
      <span className="table__muted">
        {new Date(u.created_at).toLocaleDateString(undefined, {
          day: "numeric", month: "short", year: "numeric",
        })}
      </span>
      <span className="table__actions">
        {!u.is_active && isAdmin(user?.role) && (
          <button
            className="row-action row-action--resend"
            onClick={() => onResend(u)}
            disabled={resending.has(u.id)}
            title="Resend invite"
            aria-label={`Resend invite to ${u.email}`}
          >
            {resending.has(u.id) ? "…" : "Resend"}
          </button>
        )}
        {canDelete(u) && (
          <button
            className="row-delete"
            onClick={() => setDeleteTarget(u)}
            title="Delete user"
            aria-label={`Delete ${u.email}`}
          >
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
      </span>
    </div>
  );
}

export default function Team() {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editTeams, setEditTeams] = useState(null); // user whose teams are being edited
  const [deleteTarget, setDeleteTarget] = useState(null); // user pending deletion
  const [resendResult, setResendResult] = useState(null); // invite resend result to display
  const [resending, setResending] = useState(new Set()); // user IDs with in-flight resend
  const [q, setQ] = useState("");
  const manager = isManager(user?.role);

  // While the guided tour is running, show placeholder members so the module
  // isn't empty for a brand-new account.
  const { demoMode } = useOnboarding();

  // In-module search across a member's identity, role, and teams.
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return users;
    return users.filter((u) => {
      const teams = (u.teams || []).map((t) => departmentLabel(t)).join(" ");
      const hay = [
        u.email, u.display_name, u.first_name, u.last_name, u.username, u.role, teams,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(s);
    });
  }, [users, q]);

  async function load() {
    setLoading(true);
    try {
      setUsers(await listUsers());
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function onChangeRole(id, role) {
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, role } : u)));
    try {
      await changeUserRole(id, role);
    } catch {
      load(); // revert on failure
    }
  }

  async function onResend(u) {
    setResending((prev) => new Set(prev).add(u.id));
    try {
      const result = await resendInvite(u.id);
      setResendResult(result);
    } catch {
      // silent — button returns to normal state
    } finally {
      setResending((prev) => { const s = new Set(prev); s.delete(u.id); return s; });
    }
  }

  const canEditRole = (u) => isAdmin(user?.role) && u.role !== "super_admin" && u.id !== user?.id;
  const canDelete = (u) => isAdmin(user?.role) && u.role !== "super_admin" && u.id !== user?.id;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h2 className="page-head__title">Team members</h2>
          <p className="page-head__sub">
            Everyone with access to the Living High platform.
          </p>
        </div>
        {isAdmin(user?.role) && (
          <span data-tour="team-invite">
            <Button onClick={() => setInviteOpen(true)}>+ Invite member</Button>
          </span>
        )}
      </div>

      {!loading && users.length > 0 && (
        <div className="list-search__wrap">
          <input
            className="list-search"
            placeholder="Search members by name, email, role, or team…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {q.trim() && (
            <button className="list-search__clear" onClick={() => setQ("")} aria-label="Clear search">
              ×
            </button>
          )}
        </div>
      )}

      <div className="table-card" data-tour="team-table">
        <div className="table__head">
          <span>Member</span>
          <span>Role</span>
          <span>Status</span>
          <span>Joined</span>
          <span aria-hidden="true" />
        </div>

        {loading && !demoMode ? (
          <div className="table__empty">Loading team…</div>
        ) : (demoMode ? DEMO_TEAM : users).length === 0 ? (
          <div className="table__empty">No members yet.</div>
        ) : (demoMode ? DEMO_TEAM : filtered).length === 0 ? (
          <div className="table__empty">No members match "{q.trim()}".</div>
        ) : q.trim() ? (
          (demoMode ? DEMO_TEAM : filtered).map((u, i) => (
            <MemberRow key={u.id} u={u} i={i} user={user} manager={manager}
              canEditRole={canEditRole} canDelete={canDelete}
              resending={resending} onChangeRole={onChangeRole}
              onResend={onResend} setEditTeams={setEditTeams} setDeleteTarget={setDeleteTarget} />
          ))
        ) : (
          ROLE_GROUPS.flatMap((group) => {
            const members = (demoMode ? DEMO_TEAM : users).filter((u) =>
              group.roles.includes(u.role)
            );
            if (!members.length) return [];
            return [
              <div className="table__section-heading" key={`heading-${group.key}`}>
                <span className="table__section-label">{group.label}</span>
                <span className="table__section-count">{members.length}</span>
              </div>,
              ...members.map((u, i) => (
                <MemberRow key={u.id} u={u} i={i} user={user} manager={manager}
                  canEditRole={canEditRole} canDelete={canDelete}
                  resending={resending} onChangeRole={onChangeRole}
                  onResend={onResend} setEditTeams={setEditTeams} setDeleteTarget={setDeleteTarget} />
              )),
            ];
          })
        )}
      </div>

      {inviteOpen && (
        <InviteModal
          onClose={() => setInviteOpen(false)}
          onInvited={load}
        />
      )}
      {editTeams && (
        <TeamsModal
          user={editTeams}
          onClose={() => setEditTeams(null)}
          onSaved={(updated) =>
            setUsers((prev) => prev.map((u) => (u.id === updated.id ? { ...u, teams: updated.teams } : u)))
          }
        />
      )}
      {deleteTarget && (
        <DeleteUserModal
          user={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={(id) => setUsers((prev) => prev.filter((u) => u.id !== id))}
        />
      )}
      {resendResult && (
        <ResendResultModal
          result={resendResult}
          onClose={() => setResendResult(null)}
        />
      )}
    </div>
  );
}
