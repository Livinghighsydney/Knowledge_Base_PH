# ── Living High KB (PH) backend (FastAPI) — production image ──────
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Build deps for any packages that compile from source.
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --upgrade pip && pip install -r requirements.txt

COPY . .

# Railway/hosts inject $PORT at runtime; default to 8000 locally.
ENV PORT=8000
EXPOSE 8000

# One worker by default: halves RAM on Railway and keeps the in-process
# WebSocket hub, rate limiter and caches correct (they are per-process).
ENV WEB_CONCURRENCY=1

# Apply DB migrations, then serve. Migrations are idempotent (safe on every boot).
CMD ["sh", "-c", "aerich upgrade && gunicorn app.main:app -k uvicorn.workers.UvicornWorker -w ${WEB_CONCURRENCY:-1} -b 0.0.0.0:${PORT}"]
