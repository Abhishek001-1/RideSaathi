"""Database engine and session management (SQLite by default)."""

from collections.abc import Iterator
from pathlib import Path

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings


class Base(DeclarativeBase):
    pass


def _normalise_url(url: str) -> str:
    """Hosts such as Render hand out postgres:// or postgresql:// URLs; use the psycopg 3 driver for both."""
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


def _make_engine(url: str) -> Engine:
    url = _normalise_url(url)
    connect_args = {}
    if url.startswith("sqlite"):
        connect_args["check_same_thread"] = False
        path = url.split("///", 1)[-1]
        if path and path != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(url, connect_args=connect_args, pool_pre_ping=True)

    if url.startswith("sqlite"):

        @event.listens_for(engine, "connect")
        def _sqlite_pragmas(dbapi_conn, _record):  # pragma: no cover - driver hook
            cursor = dbapi_conn.cursor()
            cursor.execute("PRAGMA journal_mode=WAL")
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

    return engine


engine = _make_engine(get_settings().database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def init_db() -> None:
    from app.db import models  # noqa: F401  (register tables)

    Base.metadata.create_all(bind=engine)
    _add_missing_columns()


# Columns added after the first release, with the SQL default for existing rows.
_ADDED_COLUMNS: dict[str, dict[str, str]] = {
    "profiles": {
        "safe_word_variants": "JSON NOT NULL DEFAULT '[]'",
        "speak_to_driver": "BOOLEAN NOT NULL DEFAULT 0",
        "passenger_name": "VARCHAR(80) NOT NULL DEFAULT ''",
        "passenger_phone": "VARCHAR(20) NOT NULL DEFAULT ''",
        "contacts": "JSON NOT NULL DEFAULT '[]'",
        "notified_contacts": "JSON NOT NULL DEFAULT '[]'",
        "passenger_lang_name": "VARCHAR(40) NOT NULL DEFAULT ''",
        "driver_lang_name": "VARCHAR(40) NOT NULL DEFAULT ''",
        "english_screens": "BOOLEAN NOT NULL DEFAULT 0",
    },
    "rides": {
        "passenger_lang_name": "VARCHAR(40) NOT NULL DEFAULT ''",
        "driver_lang_name": "VARCHAR(40) NOT NULL DEFAULT ''",
    },
    "messages": {
        "suggestions": "JSON NOT NULL DEFAULT '[]'",
        "claimed_speaker": "VARCHAR(12) NOT NULL DEFAULT ''",
    },
    "sos_events": {
        "location_updated_at": "DATETIME",
        "cancelled_at": "DATETIME",
        "passenger_name": "VARCHAR(80) NOT NULL DEFAULT ''",
        "passenger_phone": "VARCHAR(20) NOT NULL DEFAULT ''",
        "passenger_lang": "VARCHAR(8) NOT NULL DEFAULT 'en'",
        "contacts": "JSON NOT NULL DEFAULT '[]'",
        "track_token": "VARCHAR(32) NOT NULL DEFAULT ''",
    },
}


def _add_missing_columns() -> None:
    """Tiny forward-only migration so an existing database keeps working after an upgrade."""
    inspector = inspect(engine)
    with engine.begin() as conn:
        for table, columns in _ADDED_COLUMNS.items():
            if not inspector.has_table(table):
                continue
            existing = {c["name"] for c in inspector.get_columns(table)}
            for name, ddl in columns.items():
                if name not in existing:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}"))


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
