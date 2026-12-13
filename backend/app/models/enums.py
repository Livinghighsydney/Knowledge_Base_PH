"""Shared enums for models and schemas."""
from enum import Enum


class UserRole(str, Enum):
    SUPER_ADMIN = "super_admin"  # founder; full access (set via seed only)
    ADMIN = "admin"              # full access incl. team management
    GM = "gm"                    # every module except team management
    STAFF = "staff"              # add/edit knowledge base only (no delete)


# Team management (invite, list, change roles, delete users).
ADMIN_ROLES = frozenset({UserRole.SUPER_ADMIN, UserRole.ADMIN})
# Manager tier: delete pages, run migrations, view the audit log, and use every
# other module.
MANAGER_ROLES = frozenset({UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.GM})
# Roles an admin may assign (super_admin is founder-only, never assignable).
ASSIGNABLE_ROLES = frozenset({UserRole.ADMIN, UserRole.GM, UserRole.STAFF})


class PageType(str, Enum):
    BUILDING = "building"       # one per address/property, structured + free text
    DEPARTMENT = "department"   # one per internal department, wiki-style
    GENERAL = "general"         # company-wide, doesn't fit the above
    WORDPRESS = "wordpress"     # created by the WP sync (read-only in-app)


class Department(str, Enum):
    """Living High's teams — a fixed taxonomy every page is tagged under (its
    "owning" team) and that users are members of. The first seven are the
    departments shown in the Departments section; onshore/offshore are staff
    groups used for team-scoped access (personalised docs), not shown as
    department sections.

    Adding a team = add a value here + a new Aerich migration.
    """
    MARKETING = "marketing"
    ACCOUNTING = "accounting"
    LEASING = "leasing"          # Leasing (onsite)
    HELPDESK = "helpdesk"
    DIRECTORS = "directors"      # Directors / General Management
    CLEANING = "cleaning"
    MAINTENANCE = "maintenance"  # Handyman / Maintenance
    LEADERSHIP = "leadership"    # exec/leadership docs; audience = Accounting + managers
    ONSHORE = "onshore"          # onshore staff group
    OFFSHORE = "offshore"        # offshore staff group


# The true departments (shown as sections in the Departments category).
# Onshore/offshore are teams for access only.
DEPARTMENT_TEAMS = frozenset({
    Department.MARKETING, Department.ACCOUNTING, Department.LEASING,
    Department.HELPDESK, Department.DIRECTORS, Department.CLEANING,
    Department.MAINTENANCE, Department.LEADERSHIP,
})


# Cross-team read access: members of the key team may also see TEAM pages owned
# by the mapped teams (on top of their own teams + managers, who see all). This
# is how "Leadership is visible to the whole Accounting team" is enforced —
# Accounting members gain read access to Leadership-owned pages.
TEAM_EXTRA_VIEWABLE: dict[Department, frozenset[Department]] = {
    Department.ACCOUNTING: frozenset({Department.LEADERSHIP}),
}


# Departments whose pages are always TEAM-scoped, regardless of what the author
# picks — this keeps their audience exactly (owning team + TEAM_EXTRA_VIEWABLE
# grantees + managers) and prevents a Leadership doc from being set GENERAL
# (which would reach all staff / the chatbot) or RESTRICTED (which would drop
# the Accounting team).
FORCE_TEAM_DEPARTMENTS = frozenset({Department.LEADERSHIP})


class PageCategory(str, Enum):
    """Top-level bucket that drives the knowledge-base browse tree
    (Category -> Sub-category -> Documents). Distinct from PageType, which
    controls the editor shape (building pages carry structured address fields).

    Sub-category is derived per category, no extra column needed:
      properties  -> suburb
      departments -> department
      company / employees / policies / archive -> flat
    """
    PROPERTIES = "properties"     # real building/address pages, grouped by suburb
    DEPARTMENTS = "departments"   # team SOPs/docs, grouped by department
    COMPANY = "company"           # company-wide: handbooks, templates, QR codes
    EMPLOYEES = "employees"       # restricted: staff records / HR / credentials
    POLICIES = "policies"         # restricted: company policy documents
    ARCHIVE = "archive"           # de-cluttered: examples, tests, duplicates


# Categories whose pages are manager-only and never reach the chatbot. Pages
# filed here are created with visibility=RESTRICTED.
RESTRICTED_CATEGORIES = frozenset({PageCategory.EMPLOYEES, PageCategory.POLICIES})
# Hidden from the default browse tree (still reachable via explicit filter).
HIDDEN_CATEGORIES = frozenset({PageCategory.ARCHIVE})


class PageSource(str, Enum):
    MANUAL = "manual"                # authored in-app
    GOOGLE_IMPORT = "google_import"  # one-time Google Docs/Sheets migration
    WORDPRESS = "wordpress"          # ongoing WP sync
    PAPYRS = "papyrs"                # one-time Papyrs migration


class PageStatus(str, Enum):
    DRAFT = "draft"          # staff-visible, NEVER in chatbot RAG
    PUBLISHED = "published"  # eligible for chatbot RAG (if visibility=general)


class PageVisibility(str, Enum):
    GENERAL = "general"        # can reach the chatbot once published
    STAFF_ONLY = "staff_only"  # dashboard-only forever; never in RAG, even published
    TEAM = "team"              # only members of the page's owning team + managers
    RESTRICTED = "restricted"  # managers only (admin/gm/super_admin); never RAG


class AssignmentLevel(str, Enum):
    """Access level a manager grants to a specific user on a specific page via a
    per-document assignment (see app/models/page_assignment.py). An assignment
    is an ABSOLUTE grant: the assigned user can access that one page regardless
    of module/visibility/department rules. `edit` additionally lets them edit."""
    VIEW = "view"
    EDIT = "edit"


# Roles allowed to see visibility=RESTRICTED pages (Employees/Policies) and
# every TEAM page regardless of membership.
RESTRICTED_VISIBLE_ROLES = MANAGER_ROLES


# Page types a staff/admin can author directly in-app (WordPress is sync-only).
AUTHORABLE_PAGE_TYPES = frozenset(
    {PageType.BUILDING, PageType.DEPARTMENT, PageType.GENERAL}
)


class MigrationKind(str, Enum):
    PAPYRS_HANDBOOKS = "papyrs_handbooks"
    PAPYRS_EMPLOYEES = "papyrs_employees"
    PAPYRS_REFORMAT = "papyrs_reformat"  # re-fix formatting of already-migrated pages


class MigrationState(str, Enum):
    IDLE = "idle"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    PAUSED = "paused"
    AWAITING_COOKIE = "awaiting_cookie"  # paused: Papyrs session expired, needs a fresh cookie
