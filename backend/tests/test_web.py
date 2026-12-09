"""Single-container mode: FastAPI also serves the built frontend."""

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.web import mount_frontend


def _client(tmp_path):
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<title>RideSaathi</title>", encoding="utf-8")
    (tmp_path / "assets" / "app.js").write_text("console.log(1)", encoding="utf-8")
    (tmp_path / "sw.js").write_text("// sw", encoding="utf-8")
    (tmp_path / "manifest.webmanifest").write_text("{}", encoding="utf-8")
    (tmp_path.parent / "secret.txt").write_text("nope", encoding="utf-8")
    app = FastAPI()

    @app.get("/api/health")
    def health():
        return {"status": "ok"}

    mount_frontend(app, tmp_path)
    return TestClient(app)


def test_serves_app_assets_and_spa_routes(tmp_path):
    c = _client(tmp_path)
    assert c.get("/api/health").json() == {"status": "ok"}
    for path in ("/", "/ride/123", "/settings"):
        r = c.get(path)
        assert r.status_code == 200 and "RideSaathi" in r.text
        assert r.headers["cache-control"] == "no-cache"
        assert r.headers["permissions-policy"].startswith("microphone=(self)")
    r = c.get("/assets/app.js")
    assert r.status_code == 200 and "immutable" in r.headers["cache-control"]
    assert c.get("/sw.js").headers["cache-control"] == "no-cache"
    assert c.get("/manifest.webmanifest").headers["content-type"].startswith("application/manifest+json")


def test_unknown_api_is_404_and_no_path_escape(tmp_path):
    c = _client(tmp_path)
    assert c.get("/api/nope").status_code == 404
    r = c.get("/..%2Fsecret.txt")
    assert "nope" not in r.text


def test_missing_models_and_assets_are_404_not_the_app(tmp_path):
    # The app reads /models/…/manifest.json to see which offline models exist: an HTML page
    # there would look like a broken model instead of "not on this server".
    c = _client(tmp_path)
    for path in ("/models/indic-conformer/manifest.json", "/assets/gone.js"):
        r = c.get(path)
        assert r.status_code == 404 and "RideSaathi" not in r.text
