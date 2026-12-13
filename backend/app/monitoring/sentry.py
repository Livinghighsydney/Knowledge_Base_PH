from app.core.logging import get_logger

logger = get_logger(__name__)


def init(dsn: str, environment: str) -> None:
    if not dsn:
        return
    try:
        import sentry_sdk
        from sentry_sdk.integrations.fastapi import FastApiIntegration
        from sentry_sdk.integrations.logging import LoggingIntegration
        from sentry_sdk.integrations.starlette import StarletteIntegration

        sentry_sdk.init(
            dsn=dsn,
            environment=environment,
            # Capture 100% of transactions and profiles — app is lightly used
            # so volume is low. Lower these if Sentry quota becomes a concern.
            traces_sample_rate=1.0,
            profile_session_sample_rate=1.0,
            profile_lifecycle="trace",
            integrations=[
                StarletteIntegration(),
                FastApiIntegration(),
                # Forward all Python logger calls (WARNING+) to Sentry as breadcrumbs.
                # capture_sentry_logs=True also sends them as Sentry log events.
                LoggingIntegration(capture_sentry_logs=True),
            ],
        )
        logger.info("Sentry active (env=%s, traces=100%%, profiling=100%%)", environment)
    except ImportError:
        logger.warning("sentry-sdk not installed — error tracking disabled")
