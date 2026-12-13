"""Tortoise ORM / Aerich configuration.

`TORTOISE_ORM` is the single source of truth for both the running app and
Aerich migrations. As we build each domain, add its model module to the
`models` list below (keep `aerich.models` last).
"""
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from tortoise import connections

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)

# libpq/psycopg query params that asyncpg's connect() does not accept and that
# managed providers (Neon, Supabase) append to their connection strings.
_UNSUPPORTED_QUERY_PARAMS = {"channel_binding"}


def _normalize_db_url(url: str) -> str:
    """Make managed-Postgres URLs (Neon, etc.) work with Tortoise/asyncpg.

    Providers hand out `postgresql://…?sslmode=require&channel_binding=require`.
    Tortoise wants the `postgres://` scheme, asyncpg uses `ssl=` rather than
    libpq's `sslmode=`, and it rejects unknown keywords like `channel_binding`,
    so we drop those entirely.
    """
    if url.startswith("postgresql://"):
        url = "postgres://" + url[len("postgresql://"):]

    parts = urlsplit(url)
    query = []
    for key, value in parse_qsl(parts.query, keep_blank_values=True):
        if key in _UNSUPPORTED_QUERY_PARAMS:
            continue
        if key == "sslmode":
            key = "ssl"
        query.append((key, value))

    return urlunsplit(parts._replace(query=urlencode(query)))


def _with_pool_size(url: str, minsize: int, maxsize: int, idle_seconds: float) -> str:
    """Add asyncpg pool sizing (Tortoise reads `minsize`/`maxsize` and
    `max_inactive_connection_lifetime` from the URL query). minsize may be 0:
    then no connection is held open while the app is idle, so a scale-to-zero
    database (Neon) can suspend, and idle connections are closed after
    `idle_seconds`. Postgres only; left untouched for sqlite/other and for any
    value the URL already specifies."""
    parts = urlsplit(url)
    if not parts.scheme.startswith("postgres"):
        return url
    query = dict(parse_qsl(parts.query, keep_blank_values=True))
    minsize = max(0, minsize)
    query.setdefault("minsize", str(minsize))
    query.setdefault("maxsize", str(max(1, minsize, maxsize)))
    query.setdefault("max_inactive_connection_lifetime", str(float(idle_seconds)))
    return urlunsplit(parts._replace(query=urlencode(query)))


DATABASE_URL = _with_pool_size(
    _normalize_db_url(settings.database_url),
    settings.db_pool_min_size,
    settings.db_pool_max_size,
    settings.db_pool_idle_seconds,
)

TORTOISE_ORM = {
    "connections": {"default": DATABASE_URL},
    "apps": {
        "models": {
            # Model modules get added here as we build each module.
            "models": [
                "app.models.user",
                "app.models.refresh_token",
                "app.models.page",
                "app.models.page_assignment",
                "app.models.module",
                "app.models.department_section",
                "app.models.comment",
                "app.models.migration_job",
                "app.models.audit_log",
                "app.models.app_setting",
                "app.models.page_view",
                "aerich.models",
            ],
            "default_connection": "default",
        }
    },
}


async def verify_connection() -> bool:
    """Ping the database. Returns True on success, False on failure.

    Logs the outcome so startup clearly shows whether the DB is reachable.
    """
    try:
        conn = connections.get("default")
        version = await conn.execute_query_dict("SELECT version() AS version")
        logger.info("Database connection OK - %s", version[0]["version"])
        return True
    except Exception as exc:  # noqa: BLE001 - report any connectivity failure
        logger.error("Database connection FAILED - %s", exc)
        return False
