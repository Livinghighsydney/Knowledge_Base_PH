"""Monitoring bootstrap — call setup(app) once from main.py."""
from app.core.logging import get_logger
from app.monitoring import sentry as _sentry
from app.monitoring.logs import StructuredLogMiddleware
from app.monitoring.slack import notify as _slack_notify
from app.services.audit_service import register_audit_hook

logger = get_logger(__name__)


def setup(app, *, sentry_dsn: str, slack_url: str, environment: str) -> None:
    _sentry.init(sentry_dsn, environment)
    app.add_middleware(StructuredLogMiddleware)
    if slack_url:
        register_audit_hook(_slack_notify)
        logger.info("Monitoring: Slack notifications active")
    else:
        logger.info("Monitoring: Slack disabled (SLACK_WEBHOOK_URL not set)")
