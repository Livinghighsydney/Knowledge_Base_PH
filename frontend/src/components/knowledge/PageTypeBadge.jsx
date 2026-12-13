const LABELS = {
  building: "Building",
  department: "Department",
  general: "General",
  wordpress: "WordPress",
};

export default function PageTypeBadge({ type }) {
  return <span className={`ptype ptype--${type}`}>{LABELS[type] || type}</span>;
}
