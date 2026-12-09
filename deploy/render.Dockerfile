# One container for free hosting (Render): FastAPI serves the API and the built app.
# Local / judging setup is still docker-compose.yml (nginx + backend); this file is not used there.
# Build context is the repository root.

# --- Build the React app -----------------------------------------------------
FROM node:20-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ .
# Where the offline speech model is hosted (optional; default /models/indic-conformer/).
ARG VITE_OFFLINE_STT_URL=""
ENV VITE_OFFLINE_STT_URL=$VITE_OFFLINE_STT_URL
# Where the offline translation models are hosted: the folder holding the three
# indictrans2-* folders (optional; default /models/). Needs CORS.
ARG VITE_OFFLINE_MODEL_URL=""
ENV VITE_OFFLINE_MODEL_URL=$VITE_OFFLINE_MODEL_URL
RUN npm run build

# --- API + static files --------------------------------------------------------
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    ENVIRONMENT=production \
    STATIC_DIR=/app/static \
    DATABASE_URL=sqlite:////app/data/ridesaathi.db

WORKDIR /app
COPY backend/requirements.txt .
RUN pip install -r requirements.txt
COPY backend/app ./app
COPY --from=web /web/dist ./static

RUN useradd --create-home --uid 1000 appuser && mkdir -p /app/data && chown -R appuser /app
USER appuser

# Render sets PORT (10000 by default).
EXPOSE 10000
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-10000} --proxy-headers --forwarded-allow-ips='*'"]
