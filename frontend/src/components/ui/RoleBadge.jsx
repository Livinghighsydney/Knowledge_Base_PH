const LABELS = {
  super_admin: "Super Admin",
  admin: "Admin",
  gm: "GM",
  staff: "Staff",
};

export default function RoleBadge({ role }) {
  return <span className={`role-badge role-badge--${role}`}>{LABELS[role] || role}</span>;
}
