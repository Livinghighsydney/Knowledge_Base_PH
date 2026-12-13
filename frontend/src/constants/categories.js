import { AREA_LABEL_LOWER } from "./region.js";

// Top-level knowledge-base categories. Values MUST match the backend
// PageCategory enum (app/models/enums.py). Drives the browse tree.
export const CATEGORIES = [
  {
    value: "properties",
    label: "Properties",
    icon: "🏠",
    sub: "suburb",
    defaultType: "building",
    desc: `Building & address pages, grouped by ${AREA_LABEL_LOWER}.`,
  },
  {
    value: "departments",
    label: "Departments",
    icon: "🏢",
    sub: "department",
    defaultType: "general",
    desc: "Team SOPs and processes, grouped by department.",
  },
  {
    value: "company",
    label: "Company / General",
    icon: "📄",
    sub: null,
    defaultType: "general",
    desc: "Company-wide handbooks, templates and assets.",
  },
  {
    value: "employees",
    label: "Employees & HR",
    icon: "🔒",
    sub: null,
    defaultType: "general",
    locked: true,
    desc: "Staff records & HR — Admins and GMs only.",
  },
  {
    value: "policies",
    label: "Policies",
    icon: "🔒",
    sub: null,
    defaultType: "general",
    locked: true,
    desc: "Company policy documents — Admins and GMs only.",
  },
  {
    value: "archive",
    label: "Archive",
    icon: "🗄️",
    sub: null,
    defaultType: "general",
    desc: "Retired, example and duplicate pages.",
  },
];

export const CATEGORY_META = Object.fromEntries(CATEGORIES.map((c) => [c.value, c]));

export const categoryLabel = (v) => CATEGORY_META[v]?.label || v || "Uncategorised";
export const categoryIcon = (v) => CATEGORY_META[v]?.icon || "📄";

// Page types a user may create from the "+ New page" menu.
export const NEW_PAGE_TYPES = [
  { type: "building", label: "Building page" },
  { type: "department", label: "Department page" },
  { type: "general", label: "General page" },
];
