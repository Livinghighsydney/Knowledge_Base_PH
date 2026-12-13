// The guided-tour script. Each step spotlights a real element (by its
// `data-tour` anchor) and explains it. Steps are filtered by authority role via
// `roles` — omit `roles` for "everyone". `target: null` renders a centered card.
//
// Ordering is grouped by `route` so the tour walks the app without bouncing
// around. Manager-only routes (/team, /audit) are only reached by roles that
// can actually open them.
import { stepAllowed } from "./roles.js";
import { AREA_LABEL_LOWER } from "../constants/region.js";

const STEPS = [
  // ── Knowledge base — the real deep dive ─────────────────────────────────
  {
    id: "kb-intro",
    route: "/knowledge",
    target: '[data-tour="kb-cards"]',
    placement: "top",
    title: "The knowledge base is the company's memory",
    body:
      "Every building, every team's process, company policies — it all lives here as pages, sorted into modules (the cards). This is also exactly what the tenant chatbot reads from, so keeping it accurate matters.",
  },
  {
    id: "kb-search",
    route: "/knowledge",
    target: '[data-tour="kb-search"]',
    placement: "bottom",
    title: "Find anything in seconds",
    body:
      "Instead of hunting through modules, just type. Search looks across every page you're allowed to see — the fastest way to answer a tenant's question.",
  },
  {
    id: "kb-open-module",
    route: "/knowledge",
    target: '[data-tour="kb-cards"] .kb-card',
    placement: "right",
    interactive: true,
    advanceOnClick: true,
    title: "Step inside a module",
    body:
      "Each card is a module. Click the first one — Properties — to open it and see what's inside.",
  },
  {
    id: "kb-cat-grouping",
    route: "/knowledge/category/properties",
    target: '[data-tour="cat-groups"]',
    placement: "top",
    title: "Inside a module",
    body:
      `Here are the module's documents. Properties are automatically grouped by ${AREA_LABEL_LOWER}; Departments group by team; other modules are a simple list. (These sample documents are just for the tour.)`,
  },
  {
    id: "kb-cat-add",
    route: "/knowledge/category/properties",
    target: '[data-tour="cat-add"]',
    placement: "left",
    title: "Adding a document",
    body:
      "“Add document” opens the editor with the right page type already chosen for this module. Let's open a document to see that editor.",
  },
  {
    id: "kb-open-doc",
    route: "/knowledge/category/properties",
    target: '[data-tour="cat-groups"] .cat-doc',
    placement: "bottom",
    interactive: true,
    advanceOnClick: true,
    title: "Open a document to edit it",
    body:
      "Click any document to open it in the editor. We'll open a sample page — nothing you touch from here is saved.",
  },
  {
    id: "kb-edit-title",
    route: "/knowledge/new?type=building&category=properties&demo=1",
    target: '[data-tour="pe-title"]',
    placement: "bottom",
    title: "This is the editor",
    body:
      `Every page has a title. Building pages also capture address, ${AREA_LABEL_LOWER}, bedrooms and bathrooms as structured fields, so details like “how many bedrooms at 12 Park Lane?” are always exact.`,
  },
  {
    id: "kb-edit-module",
    route: "/knowledge/new?type=building&category=properties&demo=1",
    target: '[data-tour="pe-module"]',
    placement: "bottom",
    title: "Which module it lives in",
    body:
      "This page belongs to the Properties module. Managers can later move a page to a different module; everyone else creates it in place.",
  },
  {
    id: "kb-edit-team",
    route: "/knowledge/new?type=building&category=properties&demo=1",
    target: '[data-tour="pe-team"]',
    placement: "bottom",
    title: "The owning team",
    body:
      "Tag the team that owns this page. On its own it's just a label — but paired with “Team only” access below, it decides exactly who can open it.",
  },
  {
    id: "kb-edit-access",
    route: "/knowledge/new?type=building&category=properties&demo=1",
    target: '[data-tour="pe-access"]',
    placement: "top",
    padding: 6,
    title: "Who can see this document",
    body:
      "This is how you give access to a document — the most important choice on the page. Pick one:",
    points: [
      "Everyone — all staff can read it, and the chatbot can use it once published.",
      "Team only — only the owning team (set above) plus managers; never sent to the chatbot.",
      "Locked — managers only (Admins & GMs). Employees & Policies pages use this automatically.",
      "On top of this, the module itself can gate access — a page is only reachable if you can open its module at all.",
    ],
  },
  {
    id: "kb-edit-content",
    route: "/knowledge/new?type=building&category=properties&demo=1",
    target: '[data-tour="pe-content"]',
    placement: "top",
    title: "Write it like a wiki",
    body:
      "Everything else goes in the rich editor — headings, lists, links, images. No file uploads, no attachments to download: the content is the page.",
  },
  {
    id: "kb-edit-save",
    route: "/knowledge/new?type=building&category=properties&demo=1",
    target: '[data-tour="pe-save"]',
    placement: "left",
    title: "Save — and it's live everywhere",
    body:
      "Saving applies instantly: the AI search index is regenerated so the chatbot reflects your change on the very next question, and the edit is written to the audit trail. (This is a preview — nothing is saved now.)",
  },
  // ── Modules management (Admin only, with a real interaction) ─────────────
  {
    id: "kb-modules-manage",
    route: "/knowledge",
    target: '[data-tour="kb-add-module"]',
    placement: "bottom",
    roles: ["admin", "super_admin"],
    title: "Modules are yours to shape",
    body:
      "You've seen inside a module — as an Admin you also control which modules exist. Hover any card to edit its name, icon, or access; the built-ins (Properties, Departments, Archive…) can be re-styled but not deleted.",
  },
  {
    id: "kb-modules-add",
    route: "/knowledge",
    target: '[data-tour="kb-add-module"]',
    placement: "bottom",
    roles: ["admin", "super_admin"],
    interactive: true,
    advanceOnClick: true,
    title: "Try it — add a module",
    body:
      "Go ahead and open the module builder. Nothing is saved until you hit Create, so it's safe to explore.",
  },
  {
    id: "kb-module-editor",
    route: "/knowledge",
    target: ".modal--wide",
    placement: "right",
    roles: ["admin", "super_admin"],
    padding: 6,
    title: "Name it, style it, lock it down",
    body:
      "This is where a module is defined. Pick a name and an icon, then set who can open it — that's the module's access boundary, one level above the per-document access you just saw.",
    points: [
      "Staff can access — turn off to make the whole module managers-only.",
      "Limit to teams — restrict it to specific teams (empty = all staff).",
      "Managers (GM & Admin) always have access, regardless of these settings.",
      "Hide from global search — keep its pages out of default search, like Archive.",
    ],
  },

  // ── Team (managers only) ────────────────────────────────────────────────
  {
    id: "team-intro",
    route: "/team",
    target: '[data-tour="team-table"]',
    placement: "top",
    roles: ["gm", "admin", "super_admin"],
    title: "Everyone with access, in one place",
    body:
      "This is your team roster — names, roles, status, and which teams each person belongs to. (The rows below are sample data, just for this tour.)",
  },
  {
    id: "team-teams",
    route: "/team",
    target: '[data-tour="team-table"]',
    placement: "top",
    roles: ["gm", "admin", "super_admin"],
    title: "Team memberships control document access",
    body:
      "Each member's team tags decide which “Team”-scoped pages they can open. Hit “Edit” on anyone to change their teams — add someone to Maintenance and they instantly see every Maintenance-only page, and nothing changes for the pages they shouldn't see.",
  },
  {
    id: "team-invite",
    route: "/team",
    target: '[data-tour="team-invite"]',
    placement: "left",
    roles: ["admin", "super_admin"],
    title: "Invite a new member",
    body:
      "Send a personalised invite by email. You choose their role and teams up front — they click the link, set their own password, and land straight in a workspace already scoped to them.",
    points: [
      "Role sets what they can do (Staff, GM, or Admin).",
      "Teams set which team-scoped documents they can see.",
      "No password is ever set by you — they create their own.",
    ],
  },
  {
    id: "team-roles",
    route: "/team",
    target: '[data-tour="team-table"]',
    placement: "top",
    roles: ["admin", "super_admin"],
    title: "Change roles or remove people",
    body:
      "Change anyone's role right from their row — the switch takes effect immediately. You can also remove a member entirely. The founder's Super Admin account is protected and can't be changed or deleted.",
    points: [
      "Staff — add and edit knowledge base pages.",
      "GM — every module, plus team access, except inviting/role changes.",
      "Admin — full control of the workspace.",
    ],
  },

  // ── Audit log (managers only) ───────────────────────────────────────────
  {
    id: "audit-intro",
    route: "/audit",
    target: '[data-tour="audit-list"]',
    placement: "top",
    roles: ["gm", "admin", "super_admin"],
    title: "Nothing happens without a trace",
    body:
      "Every change anyone makes — a page edit, an invite, a role change — is recorded here, forever. It's read-only and manager-only. (These entries are sample data for the tour.)",
  },
  {
    id: "audit-expand",
    route: "/audit",
    target: '[data-tour="audit-list"]',
    placement: "top",
    roles: ["gm", "admin", "super_admin"],
    title: "See exactly what changed",
    body:
      "Click any entry to expand it and see the before/after of every field. If a price or a policy ever looks wrong, this tells you who changed it, when, and from what.",
  },
  {
    id: "audit-filters",
    route: "/audit",
    target: '[data-tour="audit-filters"]',
    placement: "bottom",
    roles: ["gm", "admin", "super_admin"],
    title: "Zero in on what you need",
    body:
      "Filter by who did it, what kind of action, which entity, or a date range — and search free-text. Perfect for reviewing one person's activity or tracing a specific incident.",
  },
  {
    id: "audit-live",
    route: "/audit",
    target: '[data-tour="audit-live"]',
    placement: "left",
    roles: ["gm", "admin", "super_admin"],
    title: "It updates live",
    body:
      "This indicator shows the log is streaming in real time. New actions appear at the top the instant they happen — no refresh needed.",
  },

  // ── Wrap-up (everyone) ──────────────────────────────────────────────────
  {
    id: "profile",
    route: "/knowledge",
    target: '[data-tour="profile"]',
    placement: "left",
    title: "Your profile & settings",
    body:
      "Up here in the top bar is you. Open it to change your photo, display name, or password anytime, or to sign out. Your role is shown here too.",
  },
  {
    id: "help",
    route: "/knowledge",
    target: '[data-tour="help"]',
    placement: "bottom",
    title: "Replay this guide anytime",
    body:
      "Whenever you need a refresher, click this help button to run the whole tour again. And if your role ever changes, an updated guide will greet you automatically.",
  },
  {
    id: "done",
    route: "/knowledge",
    target: null,
    placement: "center",
    title: "You're all set 🎉",
    body:
      "That's the whole platform. Everything you learned is one click away from the top bar — and the help button is always there if you want this tour again. Welcome to Living High.",
  },
];

// Steps this role should actually see, in order.
export function buildSteps(role) {
  return STEPS.filter((s) => stepAllowed(s, role));
}

// Routes the tour will visit for this role — used to know when demo data is
// worth injecting.
export const DEMO_ROUTES = new Set(["/team", "/audit"]);
