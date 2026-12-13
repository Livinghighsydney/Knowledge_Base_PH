"""Centralized logging setup.

Call `setup_logging()` once at startup (done in main.py). Every module gets its
logger via `get_logger(__name__)` so all app logs share one format and level.
"""
import logging
import sys

from app.core.config import settings

LOG_FORMAT = "%(asctime)s | %(levelname)-8s | %(name)s | %(message)s"
DATE_FORMAT = "%Y-%m-%d %H:%M:%S"

# Root logger name for the whole app; child loggers hang off this.
APP_LOGGER = "livinghigh"


def setup_logging() -> None:
    """Configure the app logger with a single stdout handler."""
    level = logging.DEBUG if settings.debug else logging.INFO

    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(logging.Formatter(LOG_FORMAT, datefmt=DATE_FORMAT))

    app_logger = logging.getLogger(APP_LOGGER)
    app_logger.handlers.clear()
    app_logger.addHandler(handler)
    app_logger.setLevel(level)
    # Don't bubble up to the root logger (avoids duplicate lines under uvicorn).
    app_logger.propagate = False

    app_logger.debug("Logging configured at level %s", logging.getLevelName(level))


def get_logger(name: str) -> logging.Logger:
    """Return a child logger under the app namespace (e.g. 'livinghigh.<name>')."""
    if name == APP_LOGGER or name.startswith(APP_LOGGER + "."):
        return logging.getLogger(name)
    return logging.getLogger(f"{APP_LOGGER}.{name}")
