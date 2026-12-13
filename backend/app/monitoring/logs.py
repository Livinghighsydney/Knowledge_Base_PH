import json
import time
import uuid

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request

from app.core.logging import get_logger

logger = get_logger("monitoring.request")

# Paths to skip — noisy, low-value
_SKIP = {"/", "/health", "/docs", "/openapi.json"}


class StructuredLogMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        if request.url.path in _SKIP:
            return await call_next(request)

        req_id = uuid.uuid4().hex[:8]
        start = time.monotonic()
        response = await call_next(request)
        duration_ms = round((time.monotonic() - start) * 1000)

        record: dict = {
            "req_id": req_id,
            "method": request.method,
            "path": request.url.path,
            "status": response.status_code,
            "duration_ms": duration_ms,
        }
        # Include user_id if a downstream dependency set it on request.state
        user_id = getattr(request.state, "user_id", None)
        if user_id:
            record["user_id"] = user_id

        logger.info(json.dumps(record))
        return response
