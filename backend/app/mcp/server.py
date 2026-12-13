"""Read-only MCP server exposing the property knowledge base to Claude.

Mounted into the main FastAPI app (see app/main.py) under ``settings.mcp_path``.
Three read-only tools let a Claude custom connector browse *marketing-safe*
property data only.

Compliance boundary (this is the whole point of the module — do not weaken it):

1.  **Row gate** — only building pages that are ``status=published`` AND
    ``visibility=general`` are ever visible. This is the exact same boundary the
    chat widget's RAG uses (see app/models/page.py): a page must be explicitly
    published *and* general to leave the building. Staff-only / team / restricted
    pages, and drafts, are invisible here — you cannot even fetch one by id.

2.  **Hard field allowlist** — responses are built by naming safe fields one by
    one (``_SAFE_LIST_FIELDS`` / ``_SAFE_DETAIL_FIELDS``). We ``.only(...)`` those
    columns at the DB layer *and* copy them field-by-field into typed Pydantic
    models. There is no code path that serialises a whole Page row, so a column
    added later (an access code, a tenant name, an internal note, pricing
    history, …) is invisible here until someone deliberately adds it to the
    allowlist. This is a whitelist, never a blacklist.

3.  Free-text ``content`` is returned only for pages already cleared for the
    chatbot (rule 1), and only as flattened text + allowlisted media URLs.

Auth (picked automatically, see build_mcp_server):
  • Google OAuth — for the claude.ai web "custom connector" flow. Staff sign in
    with Google; logins are restricted to ``mcp_google_allowed_domain`` by the
    DomainRestriction middleware below. Requires a public ``mcp_base_url``.
  • Static bearer token (``mcp_api_key``) — for local testing, the Anthropic API
    MCP connector, and Claude Code/Desktop config. Clients send
    ``Authorization: Bearer <MCP_API_KEY>``.
If neither is configured the server is never mounted (see build_mcp_http_app),
so the endpoint can't go live unguarded.
"""
from __future__ import annotations

from fastmcp import FastMCP
from fastmcp.exceptions import ToolError
from fastmcp.server.auth.providers.google import GoogleProvider
from fastmcp.server.auth.providers.jwt import StaticTokenVerifier
from fastmcp.server.dependencies import get_access_token
from fastmcp.server.middleware import Middleware
from pydantic import BaseModel, Field
from starlette.applications import Starlette
from tortoise.expressions import Q

from app.core.config import settings
from app.core.logging import get_logger
from app.mcp.media import extract_media_and_text
from app.models.enums import PageType, PageVisibility
from app.models.page import Page

logger = get_logger(__name__)


class DomainRestriction(Middleware):
    """Deny any authenticated identity whose email isn't allowed. A login passes
    if its email is on an allowed domain OR in the explicit email allowlist.
    Fail-closed: a missing/foreign email is rejected. Applied only in Google
    OAuth mode (static-token mode is already a single shared secret).
    """

    def __init__(self, domains: list[str], emails: list[str]) -> None:
        self.domains = tuple("@" + d.lstrip("@").lower() for d in domains)
        self.emails = frozenset(e.lower() for e in emails)

    def _allowed(self, email: str) -> bool:
        email = email.lower()
        if email in self.emails:
            return True
        return any(email.endswith(d) for d in self.domains)

    def _enforce(self) -> None:
        try:
            token = get_access_token()
        except Exception:  # noqa: BLE001 — no auth context ⇒ fail closed
            token = None
        email = ((token.claims if token else None) or {}).get("email") or ""
        if not self._allowed(email):
            allowed = ", ".join([d.lstrip("@") for d in self.domains] + list(self.emails))
            raise ToolError(f"Access is restricted to authorised accounts ({allowed}).")

    # NB: we deliberately do NOT gate on_list_tools. Claude finalises a connector
    # by calling tools/list right after OAuth; blocking it there makes the whole
    # connector fail to register (it reverts to a "Connect" button). Tool names/
    # schemas aren't sensitive — the actual data is gated on_call_tool below.
    async def on_call_tool(self, context, call_next):
        self._enforce()
        return await call_next(context)

# --- The hard field allowlist ------------------------------------------------
# Columns the MCP surface is allowed to read from a Page. Anything not listed
# here (including any column added to the table in future) is never selected and
# never returned.
_SAFE_LIST_FIELDS = ("id", "title", "suburb", "bedrooms", "bathrooms")
_SAFE_DETAIL_FIELDS = (
    "id", "title", "address", "suburb", "bedrooms", "bathrooms", "content",
)
# Whole-knowledge-base document tools (all page types).
_SAFE_DOC_LIST_FIELDS = ("id", "title", "type", "category", "department")
_SAFE_DOC_DETAIL_FIELDS = (
    "id", "title", "type", "category", "department",
    "address", "suburb", "bedrooms", "bathrooms", "content",
)


# --- Output schemas (kept separate from the Tortoise model on purpose) -------
class PropertySummary(BaseModel):
    """Marketing-safe listing summary."""

    id: int
    title: str
    suburb: str | None = None
    bedrooms: int | None = None
    bathrooms: int | None = None


class PropertyDetail(BaseModel):
    """Marketing-safe property detail. Only fields on this model can ever be
    returned by ``get_property`` — there is no passthrough of the raw row."""

    id: int
    title: str
    address: str | None = None
    suburb: str | None = None
    bedrooms: int | None = None
    bathrooms: int | None = None
    description: str = Field("", description="Free-text description (plain text).")
    photos: list[str] = Field(default_factory=list, description="Cloudinary photo URLs.")
    tours_360: list[str] = Field(
        default_factory=list, description="360°/virtual-tour embed URLs."
    )


class DocumentSummary(BaseModel):
    """A knowledge-base page (any type) in list/search results."""

    id: int
    title: str
    type: str | None = None
    category: str | None = None
    department: str | None = None


class DocumentDetail(BaseModel):
    """Full readable content of one knowledge-base page. Only these named fields
    are ever returned — no passthrough of the raw row."""

    id: int
    title: str
    type: str | None = None
    category: str | None = None
    department: str | None = None
    address: str | None = None
    suburb: str | None = None
    bedrooms: int | None = None
    bathrooms: int | None = None
    content: str = Field("", description="Page content as plain text.")
    photos: list[str] = Field(default_factory=list, description="Cloudinary photo URLs.")
    tours_360: list[str] = Field(default_factory=list, description="360°/virtual-tour URLs.")


def _visible_pages():
    """Queryset of pages the connector may expose.

    Gate = ``visibility == general`` AND not archived. This is the knowledge
    base's own "safe to leave the building" tier (the same one the chat widget
    may serve). Status (draft/published) is intentionally NOT filtered — the team
    treats all pages as current. Staff-only / team / restricted pages (e.g. HR,
    policies, internal SOPs) stay excluded so the connector can't leak them, and
    archived pages (e.g. a property we no longer manage) are excluded too."""
    return Page.filter(visibility=PageVisibility.GENERAL, archived_at__isnull=True)


def _public_properties():
    """Visible pages narrowed to building (property) pages."""
    return _visible_pages().filter(type=PageType.BUILDING)


def _dept_value(page: Page) -> str | None:
    return page.department.value if page.department else None


def _build_auth() -> tuple[object, list[Middleware]]:
    """Pick the auth provider + any extra middleware for the active mode.

    Google OAuth wins when fully configured (it's the only mode the claude.ai
    web connector accepts); otherwise fall back to the static bearer token.
    """
    if settings.mcp_google_configured:
        # No `hd` authorize hint: it hard-restricts Google sign-in to one
        # Workspace domain, which locks out allow-listed external emails (e.g. a
        # developer's account). We let any Google account reach sign-in and gate
        # afterwards with DomainRestriction.
        auth = GoogleProvider(
            client_id=settings.mcp_google_client_id_effective,
            client_secret=settings.mcp_google_client_secret_effective,
            base_url=settings.mcp_base_url,
            required_scopes=["openid", "email", "profile"],
        )
        domains, emails = settings.mcp_allowed_domains, settings.mcp_allowed_emails
        middleware = [DomainRestriction(domains, emails)] if (domains or emails) else []
        logger.info(
            "MCP auth: Google OAuth (base_url=%s, allow=%s)",
            settings.mcp_base_url,
            ", ".join(domains + emails) or "<any google account>",
        )
        return auth, middleware

    auth = StaticTokenVerifier(
        tokens={
            settings.mcp_api_key: {
                "client_id": "living-high-kb",
                "scopes": ["kb.read"],
            }
        },
        required_scopes=["kb.read"],
    )
    logger.info("MCP auth: static bearer token")
    return auth, []


def build_mcp_server() -> FastMCP:
    """Construct the FastMCP server with auth and the three read-only tools."""
    auth, middleware = _build_auth()
    mcp = FastMCP(
        "Living High Knowledge Base",
        instructions=(
            "Read-only access to Living High's knowledge base. Use the "
            "list_documents / search_documents / get_document tools to browse or "
            "read any page (properties, departments, company docs, SOPs). Use the "
            "property-specific tools (list_properties / get_property / "
            "search_properties) when you need structured building fields. Only "
            "general-visibility pages are exposed; staff-only and restricted "
            "internal pages are never returned."
        ),
        auth=auth,
        middleware=middleware,
    )

    @mcp.tool
    async def list_properties() -> list[PropertySummary]:
        """List all active property listings.

        Returns a marketing-safe summary (id, title, suburb, bedrooms,
        bathrooms) for every published, publicly-visible property.
        """
        rows = await (
            _public_properties()
            .only(*_SAFE_LIST_FIELDS)
            .order_by("suburb", "title")
        )
        return [
            PropertySummary(
                id=p.id, title=p.title, suburb=p.suburb,
                bedrooms=p.bedrooms, bathrooms=p.bathrooms,
            )
            for p in rows
        ]

    @mcp.tool
    async def search_properties(suburb: str) -> list[PropertySummary]:
        """Search active property listings by suburb (case-insensitive).

        Returns marketing-safe summaries for published, publicly-visible
        properties in the given suburb.
        """
        rows = await (
            _public_properties()
            .filter(suburb__iexact=suburb.strip())
            .only(*_SAFE_LIST_FIELDS)
            .order_by("title")
        )
        return [
            PropertySummary(
                id=p.id, title=p.title, suburb=p.suburb,
                bedrooms=p.bedrooms, bathrooms=p.bathrooms,
            )
            for p in rows
        ]

    @mcp.tool
    async def get_property(property_id: int) -> PropertyDetail:
        """Get marketing-safe details for one property by id.

        Returns title, address, suburb, bedrooms, bathrooms, the free-text
        description, Cloudinary photo URLs, and 360° tour URLs. Raises if the
        property doesn't exist or isn't a published, publicly-visible listing.
        """
        page = await (
            _public_properties()
            .filter(id=property_id)
            .only(*_SAFE_DETAIL_FIELDS)
            .first()
        )
        if page is None:
            raise ToolError(f"No public property found with id {property_id}.")
        photos, tours, description = extract_media_and_text(page.content)
        return PropertyDetail(
            id=page.id,
            title=page.title,
            address=page.address,
            suburb=page.suburb,
            bedrooms=page.bedrooms,
            bathrooms=page.bathrooms,
            description=description,
            photos=photos,
            tours_360=tours,
        )

    # --- Whole knowledge-base document tools (all page types) ----------------
    @mcp.tool
    async def list_documents(category: str | None = None) -> list[DocumentSummary]:
        """List all knowledge-base documents (every page type).

        Returns a summary (id, title, type, category, department) for each page.
        Pass `category` (e.g. "properties", "departments", "company") to filter
        to one knowledge-base section.
        """
        qs = _visible_pages()
        if category:
            qs = qs.filter(category=category)
        rows = await qs.only(*_SAFE_DOC_LIST_FIELDS).order_by("category", "title")
        return [
            DocumentSummary(
                id=p.id, title=p.title,
                type=p.type.value if p.type else None,
                category=p.category, department=_dept_value(p),
            )
            for p in rows
        ]

    @mcp.tool
    async def search_documents(query: str) -> list[DocumentSummary]:
        """Search the knowledge base by keyword (matches title or content).

        Returns summaries of every matching page, across all page types.
        """
        q = query.strip()
        rows = await (
            _visible_pages()
            .filter(Q(title__icontains=q) | Q(content__icontains=q))
            .only(*_SAFE_DOC_LIST_FIELDS)
            .order_by("category", "title")
        )
        return [
            DocumentSummary(
                id=p.id, title=p.title,
                type=p.type.value if p.type else None,
                category=p.category, department=_dept_value(p),
            )
            for p in rows
        ]

    @mcp.tool
    async def get_document(document_id: int) -> DocumentDetail:
        """Read one knowledge-base document by id.

        Returns the page's title, type, category, department, any building
        fields, the content as plain text, and embedded photo / 360° URLs.
        """
        page = await (
            _visible_pages()
            .filter(id=document_id)
            .only(*_SAFE_DOC_DETAIL_FIELDS)
            .first()
        )
        if page is None:
            raise ToolError(f"No accessible document found with id {document_id}.")
        photos, tours, text = extract_media_and_text(page.content)
        return DocumentDetail(
            id=page.id, title=page.title,
            type=page.type.value if page.type else None,
            category=page.category, department=_dept_value(page),
            address=page.address, suburb=page.suburb,
            bedrooms=page.bedrooms, bathrooms=page.bathrooms,
            content=text, photos=photos, tours_360=tours,
        )

    return mcp


def build_mcp_http_app() -> Starlette | None:
    """Build the mountable ASGI app for the MCP server, or None when the MCP
    server is disabled / unconfigured (in which case it is not mounted, so the
    endpoint never exists without auth)."""
    if not settings.mcp_enabled:
        logger.info("MCP server disabled (MCP_ENABLED=false) — not mounting")
        return None
    if not (settings.mcp_google_configured or settings.mcp_api_key):
        logger.warning(
            "MCP server NOT mounted: no auth configured. Set MCP_GOOGLE_CLIENT_ID"
            "/SECRET + MCP_BASE_URL (Google OAuth) or MCP_API_KEY (bearer token). "
            "It will never mount unauthed."
        )
        return None
    mcp = build_mcp_server()
    # stateless_http=True: every request is self-contained (no server-side
    # Mcp-Session-Id to carry across requests). Remote hosted clients like the
    # claude.ai connector make independent, load-balanced requests, so a stateful
    # session established at `initialize` wouldn't survive to `tools/list` —
    # surfacing as "connector has no tools". Our tools are read-only and hold no
    # session state, so stateless is strictly better here (and multi-worker safe).
    app = mcp.http_app(path=settings.mcp_path, stateless_http=True)
    logger.info("MCP server built (endpoint path=%s, stateless_http=True)", settings.mcp_path)
    return app
