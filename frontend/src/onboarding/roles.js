// Role helpers + human-facing copy for the onboarding guide.

export const isAdmin = (role) => role === "admin" || role === "super_admin";
export const isManager = (role) =>
  role === "gm" || role === "admin" || role === "super_admin";
export const isStaff = (role) => role === "staff";

// A step's `roles` list, when present, restricts it to those authority roles.
export const stepAllowed = (step, role) =>
  !step.roles || step.roles.includes(role);

export const ROLE_LABEL = {
  super_admin: "Super Admin",
  admin: "Admin",
  gm: "General Manager",
  staff: "Staff",
};

// The one-line role summary shown on the welcome screen.
export const ROLE_TAGLINE = {
  super_admin:
    "You have the keys to everything — the team, the knowledge base, and the full audit trail.",
  admin:
    "You run the workspace: invite people, set roles and teams, edit anything, and watch the audit log.",
  gm: "You oversee every module — the knowledge base, conversations, team access, and the audit log.",
  staff:
    "You keep the knowledge base alive — writing and maintaining the pages the whole company relies on.",
};

// What we promise to walk them through, per role (welcome-screen bullets).
export const ROLE_HIGHLIGHTS = {
  super_admin: [
    "Navigating the workspace",
    "The knowledge base & document access",
    "Teams, invitations & roles",
    "Reading the audit log",
  ],
  admin: [
    "Navigating the workspace",
    "The knowledge base & document access",
    "Teams, invitations & roles",
    "Reading the audit log",
  ],
  gm: [
    "Navigating the workspace",
    "The knowledge base & document access",
    "Team access & memberships",
    "Reading the audit log",
  ],
  staff: [
    "Navigating the workspace",
    "The knowledge base & how to add pages",
    "Choosing who can see a document",
    "Where to get help anytime",
  ],
};
