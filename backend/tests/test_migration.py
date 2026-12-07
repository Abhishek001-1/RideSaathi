"""An existing database from before the new profile columns keeps working."""

from sqlalchemy import create_engine, inspect, text

from app.db import session as db_session


def test_missing_profile_columns_are_added(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'old.db'}")
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE profiles (device_id VARCHAR(64) PRIMARY KEY, safe_word VARCHAR(80))"))
        conn.execute(text("INSERT INTO profiles (device_id, safe_word) VALUES ('d1', 'blue umbrella')"))
    monkeypatch.setattr(db_session, "engine", engine)

    db_session._add_missing_columns()
    db_session._add_missing_columns()  # idempotent

    cols = {c["name"] for c in inspect(engine).get_columns("profiles")}
    assert {"safe_word_variants", "speak_to_driver", "passenger_name", "passenger_phone", "contacts", "notified_contacts"} <= cols
    with engine.connect() as conn:
        row = conn.execute(text("SELECT safe_word_variants, speak_to_driver FROM profiles")).one()
    assert row == ("[]", 0)
