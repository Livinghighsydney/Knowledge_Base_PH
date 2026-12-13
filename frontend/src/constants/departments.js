// Living High's fixed department taxonomy. Values MUST match the backend
// `Department` enum (app/models/enums.py). Every page is tagged with one of
// these as its owning team.
export const DEPARTMENTS = [
  { value: "marketing", label: "Marketing" },
  { value: "accounting", label: "Accounting" },
  { value: "leasing", label: "Leasing (onsite)" },
  { value: "helpdesk", label: "Helpdesk" },
  { value: "directors", label: "Directors / General Management" },
  { value: "cleaning", label: "Cleaning" },
  { value: "maintenance", label: "Handyman / Maintenance" },
  { value: "leadership", label: "Leadership" },
  { value: "onshore", label: "Onshore" },
  { value: "offshore", label: "Offshore" },
];

// Teams a user can belong to / a doc can be scoped to (same list as owning team).
export const TEAMS = DEPARTMENTS;

export const DEPARTMENT_LABELS = Object.fromEntries(
  DEPARTMENTS.map((d) => [d.value, d.label])
);

export const departmentLabel = (value) => DEPARTMENT_LABELS[value] || value || "";
