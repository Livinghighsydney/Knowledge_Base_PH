"""Application settings, loaded from environment / .env.

Central config for the Living High internal ops platform. Everything reads
from here rather than touching os.environ directly.
"""
import logging
from functools import lru_cache

from pydantic import AliasChoices, Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# stdlib logger (not app.core.logging) to avoid a circular import — config is
# imported extremely early, before logging is configured.
_log = logging.getLogger("livinghigh.config")

# Placeholder/dev-only secret values that must never reach production. If any of
# these is in play when ENVIRONMENT=production the app refuses to start.
_WEAK_SECRETS = {"", "123", "changeme", "change-me", "secret", "password"}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    # App
    app_name: str = "Living High KB (PH)"
    environment: str = "development"
    debug: bool = True
    host: str = "0.0.0.0"
    port: int = 8000
    api_v1_prefix: str = "/api/v1"

    # Region. IANA time zone used for analytics day/hour boundaries.
    # AU: Australia/Sydney · PH: Asia/Manila
    app_timezone: str = "Asia/Manila"
    # Footer tagline in emails. AU: "Sydney co-living operations".
    brand_tagline: str = "Philippines co-living operations"
    # Built-in modules created as removed (soft-deleted) on a fresh database.
    # PH matches AU's grid: Company / Employees / Policies are not shown.
    builtin_modules_removed: str = "company,employees,policies"
    # Comma-separated emails left out of analytics (e.g. developer accounts).
    analytics_excluded_emails: str = ""

    # Database
    postgres_host: str = "localhost"
    postgres_port: int = 5432
    postgres_user: str = "livinghigh"
    postgres_password: str = "123"
    postgres_db: str = "livinghigh"
    database_url: str = "postgres://livinghigh:123@localhost:5432/livinghigh"

    # Connection-pool sizing (Postgres only). MIN 0 keeps no idle connections
    # open, so a scale-to-zero database (Neon) can suspend when nobody is using
    # the KB; the first request after idle pays one connection handshake.
    # Total open connections ≈ db_pool_max_size × worker count (1 in PH).
    db_pool_min_size: int = 0
    db_pool_max_size: int = 5
    # Close pooled connections idle longer than this (seconds), so the DB can
    # scale to zero soon after the last request.
    db_pool_idle_seconds: float = 60.0

    # Auth — no default: must be supplied via env. A dev fallback is generated
    # at runtime (see _require_secrets) so local dev works without config, but
    # production is hard-failed if this is empty or a known-weak placeholder.
    jwt_secret: str = ""
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7
    invite_token_expire_hours: int = 72
    # Password-reset links are short-lived (a security-sensitive, single-use token).
    reset_token_expire_hours: int = 2

    # Embeddings / AI
    anthropic_api_key: str = ""
    embedding_model: str = "text-embedding-3-small"
    embedding_dim: int = 1536
    chat_model: str = "claude-opus-4-8"

    # Google import (one-time Docs migration; OAuth "External"/Testing app)
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = "http://localhost:8000/api/v1/import/google/callback"
    google_scope: str = "https://www.googleapis.com/auth/drive.readonly"
    frontend_origin: str = "https://kb.livinghigh.com.ph"

    # Papyrs one-time migration (subsite path is @<subsite>)
    papyrs_subdomain: str = ""
    papyrs_subsite: str = "home"
    # Accept the current (misspelled) PAPRYS_API_KEY as well as PAPYRS_API_TOKEN.
    papyrs_api_token: str = Field(
        default="", validation_alias=AliasChoices("PAPYRS_API_TOKEN", "PAPRYS_API_KEY")
    )
    papyrs_rate_limit_per_min: int = 6  # Papyrs caps at 6 requests / 60s
    # File downloads need a browser session cookie (the API token can't fetch
    # files). Paste the raw cookie header, e.g. "session_id=abc123".
    papyrs_session_cookie: str = ""

    # WordPress
    wordpress_base_url: str = "https://livinghigh.com.ph"
    wordpress_sync_interval_minutes: int = 60
    woocommerce_consumer_key: str = ""
    woocommerce_consumer_secret: str = ""

    # Email — invitations. Prefer Resend (HTTP API) when set; else SMTP.
    resend_api_key: str = ""
    email_from: str = "Living High Ops <onboarding@resend.dev>"
    # SMTP fallback (any provider) — used only if resend_api_key is empty.
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_use_tls: bool = True

    # Rate limiting (brute-force defence on auth endpoints). Toggle off only for
    # tests or local load work.
    rate_limit_enabled: bool = True

    # CORS
    cors_allow_origins: str = "https://kb.livinghigh.com.ph"

    # Storage (S3-compatible: DO Spaces, AWS S3, Cloudflare R2, Supabase)
    spaces_endpoint: str = ""
    spaces_region: str = ""
    spaces_bucket: str = ""
    spaces_access_key: str = ""
    spaces_secret_key: str = ""
    spaces_public_base: str = ""   # public URL base for objects (e.g. R2/CDN domain)
    spaces_public_acl: bool = True  # DO Spaces/S3 use public-read ACL; R2/Supabase do not
    # When set, uploaded objects are served through our own media proxy at
    # {media_base_url}/api/v1/media/file?src=<key>  rather than as direct
    # storage URLs. Set to the public backend root, e.g. https://api.livinghigh.com.ph
    # Required for private buckets (Supabase) — the proxy fetches via S3 credentials.
    media_base_url: str = ""

    # Cloudinary (media CDN — preferred when set; no-card free tier)
    cloudinary_cloud_name: str = ""
    cloudinary_api_key: str = ""
    cloudinary_api_secret: str = ""

    # MCP server (read-only knowledge-base connector for Claude). Mounted at the
    # backend root so OAuth discovery (/.well-known/…) resolves; the MCP endpoint
    # itself is `mcp_path` (default /mcp).
    #
    # Two auth modes, picked automatically (see app/mcp/server.py):
    #   • Google OAuth — when MCP_GOOGLE_CLIENT_ID/SECRET (or the shared
    #     GOOGLE_CLIENT_ID/SECRET) AND MCP_BASE_URL are set. This is what the
    #     claude.ai web "custom connector" flow requires. Logins are restricted
    #     to MCP_GOOGLE_ALLOWED_DOMAIN when set.
    #   • Static bearer token — when only MCP_API_KEY is set (local testing, the
    #     Anthropic API MCP connector, or Claude Code/Desktop config).
    # If neither is configured the endpoint is NOT mounted (never live unauthed).
    # Off in PH: the connector is not mounted unless MCP_ENABLED=true.
    mcp_enabled: bool = False
    mcp_path: str = "/mcp"
    # Public root URL of THIS backend, e.g. https://livinghigh-api.up.railway.app
    # Required for Google OAuth mode (used to build the OAuth callback + metadata).
    mcp_base_url: str = ""
    # Static bearer token (fallback / local + API-connector auth).
    mcp_api_key: str = ""
    # Google OAuth for the connector. Fall back to the shared GOOGLE_* creds when
    # these are blank (see effective properties below).
    mcp_google_client_id: str = ""
    mcp_google_client_secret: str = ""
    # Restrict connector logins. Comma-separated allowed email domains
    # (e.g. "livinghigh.com.ph") and/or specific allowed emails
    # (e.g. "dev@example.com"). A login is allowed if its email matches EITHER
    # list. If BOTH are empty, any authenticated Google account may connect
    # (not recommended for production). Enforced by DomainRestriction middleware.
    mcp_google_allowed_domain: str = ""
    mcp_google_allowed_emails: str = ""

    # Internal chatbot integration — shared secret for the /internal/* endpoints.
    # Set CHATBOT_API_KEY in Railway to the same value as KB_API_KEY in the chatbot.
    chatbot_api_key: str = ""
    chatbot_url: str = ""  # e.g. https://web-production-9e95d.up.railway.app

    # Monitoring
    sentry_dsn: str = ""
    slack_webhook_url: str = ""

    @property
    def mcp_allowed_domains(self) -> list[str]:
        return [d.strip().lstrip("@").lower() for d in self.mcp_google_allowed_domain.split(",") if d.strip()]

    @property
    def mcp_allowed_emails(self) -> list[str]:
        return [e.strip().lower() for e in self.mcp_google_allowed_emails.split(",") if e.strip()]

    @property
    def mcp_google_client_id_effective(self) -> str:
        return self.mcp_google_client_id or self.google_client_id

    @property
    def mcp_google_client_secret_effective(self) -> str:
        return self.mcp_google_client_secret or self.google_client_secret

    @property
    def mcp_google_configured(self) -> bool:
        return bool(
            self.mcp_google_client_id_effective
            and self.mcp_google_client_secret_effective
            and self.mcp_base_url
        )

    @property
    def analytics_excluded_emails_set(self) -> frozenset[str]:
        return frozenset(
            e.strip().lower() for e in self.analytics_excluded_emails.split(",") if e.strip()
        )

    @property
    def builtin_modules_removed_set(self) -> frozenset[str]:
        return frozenset(s.strip() for s in self.builtin_modules_removed.split(",") if s.strip())

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.cors_allow_origins.split(",") if o.strip()]

    @property
    def is_production(self) -> bool:
        return self.environment.strip().lower() in {"production", "prod"}

    @model_validator(mode="after")
    def _require_secrets(self) -> "Settings":
        """Guard production config. Hard-fail only on the things that are actually
        exploitable (a guessable JWT signing key, or the shipped dev DB creds);
        anything that's merely a hardening nicety (DEBUG on) is corrected with a
        warning rather than crashing the deploy. Local dev gets a throwaway JWT
        secret so nothing ever signs tokens with a guessable key like "123"."""
        if self.is_production:
            # DEBUG in prod isn't the vulnerability (the weak-secret default was).
            # Force it off and warn — don't block boot over it.
            if self.debug:
                _log.warning("DEBUG was enabled in production; forcing it off.")
                object.__setattr__(self, "debug", False)

            problems: list[str] = []
            # Critical: a weak/guessable signing key lets anyone forge tokens.
            if self.jwt_secret.strip().lower() in _WEAK_SECRETS or len(self.jwt_secret) < 32:
                problems.append(
                    "JWT_SECRET must be set to a strong random value (>=32 chars). "
                    "Generate one: python -c \"import secrets; print(secrets.token_urlsafe(48))\""
                )
            # Critical: still pointing at the checked-in dev database. Only
            # DATABASE_URL matters — Tortoise connects with it directly and the
            # split POSTGRES_* vars are unused (see core/database.py), so an
            # unused POSTGRES_PASSWORD=123 lying around must NOT block boot.
            if "livinghigh:123@" in self.database_url:
                problems.append(
                    "DATABASE_URL still points at the default dev database — set a "
                    "real DATABASE_URL."
                )
            if problems:
                msg = (
                    "Refusing to start: insecure configuration for "
                    "ENVIRONMENT=production:\n  - " + "\n  - ".join(problems)
                )
                _log.error(msg)
                raise ValueError(msg)
        elif not self.jwt_secret:
            # Local dev convenience: a random per-process secret. Tokens won't
            # survive a restart, which is fine for dev and far safer than "123".
            import secrets as _secrets

            object.__setattr__(self, "jwt_secret", _secrets.token_urlsafe(48))
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
