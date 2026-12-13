"""Application entrypoint.

Boots FastAPI, wires the Tortoise ORM connection to Postgres via an async
lifespan, configures CORS, and mounts the versioned API router.

Run from the `backend/` directory:  uvicorn app.main:app --reload
"""
from contextlib import asynccontextmanager, AsyncExitStack

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from tortoise.contrib.fastapi import RegisterTortoise

from app.core.config import settings
from app.core.database import TORTOISE_ORM, verify_connection
from app.core.logging import get_logger, setup_logging
from app.mcp.server import build_mcp_http_app
from app.views.v1.router import api_router
from app.views.internal.pages import router as internal_router
import app.monitoring as monitoring

setup_logging()
logger = get_logger(__name__)

# Read-only MCP connector, mounted as a sub-app when configured (else None).
# Built once at import so its lifespan can be nested into the app lifespan below.
mcp_app = build_mcp_http_app()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Open the DB connection pool on startup, close it on shutdown.

    `generate_schemas=False` because schema is owned by Aerich migrations.
    """
    logger.info("Starting %s (env=%s)", settings.app_name, settings.environment)
    async with RegisterTortoise(
        app,
        config=TORTOISE_ORM,
        generate_schemas=False,
        add_exception_handlers=True,
    ):
        logger.info("Database connection pool initialised")
        # Explicit connectivity test — logs clearly whether the DB is reachable.
        if await verify_connection():
            logger.info("Startup DB check: SUCCESS - database is reachable")
            # Seed the protected built-in knowledge-base modules (idempotent).
            try:
                from app.controllers.module_controller import ensure_builtin_modules

                await ensure_builtin_modules()
            except Exception as exc:  # noqa: BLE001 — never block startup on seeding
                logger.warning("Built-in module seeding skipped: %s", exc)
        else:
            logger.warning(
                "Startup DB check: FAILED - app is running but DB is unreachable"
            )
        # The MCP sub-app has its own lifespan (Streamable-HTTP session manager)
        # that must run for the mounted endpoint to work. Nest it here so it
        # shares this process's DB pool.
        async with AsyncExitStack() as stack:
            if mcp_app is not None:
                await stack.enter_async_context(mcp_app.lifespan(app))
            logger.info("%s startup complete", settings.app_name)
            yield
        logger.info("Shutting down — closing database connections")


# Hide interactive API docs / schema in production so the full surface isn't
# publicly enumerable.
_docs_kwargs = (
    {"docs_url": None, "redoc_url": None, "openapi_url": None}
    if settings.is_production
    else {}
)
app = FastAPI(title=settings.app_name, debug=settings.debug, lifespan=lifespan, **_docs_kwargs)

# Never combine credentialed CORS with a wildcard origin — that would let any
# site make authenticated cross-origin calls. If origins are wildcarded, drop
# credentials (and warn); otherwise allow them (needed once refresh moves to a
# cookie).
_origins = settings.cors_origins_list
_allow_credentials = "*" not in _origins
if not _allow_credentials:
    logger.warning("CORS origins include '*'; disabling allow_credentials for safety")
monitoring.setup(
    app,
    sentry_dsn=settings.sentry_dsn,
    slack_url=settings.slack_webhook_url,
    environment=settings.environment,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_credentials=_allow_credentials,
    allow_methods=["*"],
    allow_headers=["*"],
    # Cache the CORS preflight so the browser stops re-issuing an OPTIONS round
    # trip (~0.4s each) before every XHR. 24h is the effective cap browsers honor.
    max_age=86400,
)
logger.debug("CORS configured for origins: %s (credentials=%s)", _origins, _allow_credentials)

# Versioned API — all feature endpoints live under /api/v1
app.include_router(api_router, prefix=settings.api_v1_prefix)
logger.info("Mounted API router at %s", settings.api_v1_prefix)

app.include_router(internal_router, prefix="/internal")
logger.info("Mounted internal chatbot router at /internal")

@app.get("/", tags=["system"])
async def root() -> dict:
    """Root liveness probe (no DB touch)."""
    logger.debug("Root liveness probe hit")
    return {"status": "ok", "app": settings.app_name, "docs": "/docs"}


# Read-only MCP connector for Claude. Mounted at the ROOT so OAuth discovery
# documents (/.well-known/oauth-*) and the callback resolve at the domain root —
# claude.ai fetches those from root, so a sub-path mount would 404 the flow. This
# MUST be the LAST route registered: it's a catch-all, so every explicit route
# above (/, /api/v1/*) keeps precedence and only unmatched paths (the MCP
# endpoint at `settings.mcp_path`, /authorize, /token, /register, /consent,
# /auth/callback, the well-knowns) fall through to it. Only present when auth is
# configured — see app/mcp/server.py.
if mcp_app is not None:
    app.mount("", mcp_app)
    logger.info("Mounted MCP server at %s (OAuth routes at root)", settings.mcp_path)
