"""FastAPI application entrypoint."""

import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import __version__
from app.api.router import api_router
from app.core.config import get_settings
from app.core.errors import register_error_handlers
from app.core.logging import configure_logging
from app.db.session import init_db
from app.web import mount_frontend

settings = get_settings()
configure_logging(settings.log_level)
logger = logging.getLogger("ridesaathi")


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    logger.info(
        "RideSaathi %s started (translation=%s, stt=%s)",
        __version__,
        settings.translation_provider,
        "server" if settings.stt_enabled else "browser",
    )
    yield


app = FastAPI(
    title="RideSaathi API",
    version=__version__,
    description="Voice-first multilingual ride companion.",
    lifespan=lifespan,
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT"],
    allow_headers=["Content-Type", "X-Device-Id"],
)
register_error_handlers(app)
app.include_router(api_router)

# Single-container hosting: also serve the built frontend (docker-compose uses nginx).
_static_dir = os.environ.get("STATIC_DIR", "").strip()
if _static_dir and Path(_static_dir, "index.html").is_file():
    mount_frontend(app, Path(_static_dir))
