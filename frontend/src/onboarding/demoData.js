// Placeholder data injected into real modules while the guided tour is active,
// so brand-new (empty) accounts still see what a populated module looks like.
// Nothing here ever touches the backend — it's display-only, gated behind the
// onboarding `demoMode` flag and only used when the real page has no data.
// Place names are deliberately region-neutral; emails use the region domain.

import { EMAIL_DOMAIN } from "../constants/region.js";

const now = Date.now();
const ago = (mins) => new Date(now - mins * 60_000).toISOString();

// Team page — fake members with mixed roles, statuses, and team memberships.
export const DEMO_TEAM = [
  {
    id: "demo-1",
    email: `derek@${EMAIL_DOMAIN}`,
    display_name: "Derek Chan",
    full_name: "Derek Chan",
    first_name: "Derek",
    username: null,
    avatar_url: null,
    role: "admin",
    teams: ["directors"],
    is_active: true,
    created_at: ago(60 * 24 * 40),
  },
  {
    id: "demo-2",
    email: `amelia@${EMAIL_DOMAIN}`,
    display_name: "Amelia Reed",
    full_name: "Amelia Reed",
    first_name: "Amelia",
    username: null,
    avatar_url: null,
    role: "gm",
    teams: ["leasing", "helpdesk"],
    is_active: true,
    created_at: ago(60 * 24 * 22),
  },
  {
    id: "demo-3",
    email: `sam@${EMAIL_DOMAIN}`,
    display_name: "Sam Okoro",
    full_name: "Sam Okoro",
    first_name: "Sam",
    username: null,
    avatar_url: null,
    role: "staff",
    teams: ["maintenance"],
    is_active: true,
    created_at: ago(60 * 24 * 9),
  },
  {
    id: "demo-4",
    email: `priya@${EMAIL_DOMAIN}`,
    display_name: "Priya Nair",
    full_name: "Priya Nair",
    first_name: "Priya",
    username: null,
    avatar_url: null,
    role: "staff",
    teams: ["offshore", "accounting"],
    is_active: false, // pending invite
    created_at: ago(60 * 5),
  },
];

// Sample documents shown *inside* a module during the tour, so the by-area
// grouping and the "open a document" step work on an empty account. Shaped like
// building pages (they carry a suburb). Never persisted.
export const DEMO_CAT_DOCS = [
  { id: "demo-p1", title: "12 Park Lane", type: "building", suburb: "Riverside", department: "leasing", visibility: "team", updated_at: ago(60 * 24 * 3) },
  { id: "demo-p2", title: "8 Park Lane — Unit 4", type: "building", suburb: "Riverside", department: "leasing", visibility: "general", updated_at: ago(60 * 24 * 11) },
  { id: "demo-p3", title: "40 Hill St", type: "building", suburb: "Hillside", department: "leasing", visibility: "general", updated_at: ago(60 * 24 * 6) },
  { id: "demo-p4", title: "5 Wharf Apartments", type: "building", suburb: "Harbourside", department: "leasing", visibility: "team", updated_at: ago(60 * 24 * 20) },
];

// Pre-filled editor content for the tour's "editing a document" step. The tour
// navigates to the real editor with ?demo=1, which loads this and disables
// saving so nothing is written.
export const DEMO_EDITOR = {
  type: "building",
  category: "properties",
  title: "12 Park Lane",
  address: "12 Park Lane",
  suburb: "Riverside",
  bedrooms: 3,
  bathrooms: 2,
  department: "leasing",
  visibility: "team",
  content:
    "<h2>House rules</h2><p>Quiet hours 10pm–7am. No smoking indoors. Bins out Tuesday night.</p>" +
    "<h3>Wi-Fi</h3><p>Network: <strong>LivingHigh-ParkLane</strong> · Password: <strong>seabreeze2024</strong></p>" +
    "<h3>Parking</h3><p>One allocated space per unit in the rear lot. Visitor parking on the street.</p>",
};

// Audit log — fake mutations with before/after so the diff view has something
// to expand.
export const DEMO_AUDIT = [
  {
    id: "demo-a1",
    action: "update",
    entity_type: "page",
    entity_id: 128,
    actor: { id: "demo-2", name: "Amelia Reed", email: `amelia@${EMAIL_DOMAIN}`, avatar_url: null },
    before: { title: "Park Lane — House Rules", visibility: "team" },
    after: { title: "Park Lane — House Rules", visibility: "general" },
    created_at: ago(3),
  },
  {
    id: "demo-a2",
    action: "invite",
    entity_type: "user",
    entity_id: 41,
    actor: { id: "demo-1", name: "Derek Chan", email: `derek@${EMAIL_DOMAIN}`, avatar_url: null },
    before: null,
    after: { email: `priya@${EMAIL_DOMAIN}`, role: "staff", teams: ["offshore", "accounting"] },
    created_at: ago(26),
  },
  {
    id: "demo-a3",
    action: "change_role",
    entity_type: "user",
    entity_id: 12,
    actor: { id: "demo-1", name: "Derek Chan", email: `derek@${EMAIL_DOMAIN}`, avatar_url: null },
    before: { role: "staff" },
    after: { role: "gm" },
    created_at: ago(140),
  },
  {
    id: "demo-a4",
    action: "create",
    entity_type: "page",
    entity_id: 201,
    actor: { id: "demo-3", name: "Sam Okoro", email: `sam@${EMAIL_DOMAIN}`, avatar_url: null },
    before: null,
    after: { title: "Maintenance — Callout SOP", category: "departments" },
    created_at: ago(300),
  },
];
