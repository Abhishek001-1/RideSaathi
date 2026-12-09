"""Serve the built React app from FastAPI, for single-container hosting (e.g. Render).

docker-compose uses nginx for this instead. Here it is switched on only when the
`STATIC_DIR` environment variable points at the frontend's `dist` folder.
"""

from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse

_SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    # Mic and location are used by this app only.
    "Permissions-Policy": "microphone=(self), geolocation=(self), camera=()",
    # Cross-origin isolation: lets offline speech-to-text use several CPU threads.
    # "credentialless" still allows fonts and map tiles from other sites.
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Embedder-Policy": "credentialless",
}
# Updates to these must reach installed phones, so they are always revalidated.
_NO_CACHE = {"index.html", "sw.js", "manifest.webmanifest"}


def mount_frontend(app: FastAPI, root: Path) -> None:
    root = root.resolve()
    index = root / "index.html"
    app.add_middleware(GZipMiddleware, minimum_size=1024)

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        for name, value in _SECURITY_HEADERS.items():
            response.headers.setdefault(name, value)
        return response

    @app.api_route("/{path:path}", methods=["GET", "HEAD"], include_in_schema=False)
    async def frontend(path: str):
        # Unknown API paths stay JSON 404s, never the app page.
        if path == "api" or path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not found")
        if path:
            candidate = (root / path).resolve()
            if candidate.is_file() and candidate.is_relative_to(root):
                if path.startswith("assets/"):
                    headers = {"Cache-Control": "public, max-age=31536000, immutable"}
                elif candidate.name in _NO_CACHE:
                    headers = {"Cache-Control": "no-cache"}
                else:
                    headers = {}
                # .mjs must be JavaScript or browsers won't run it (offline speech's runtime).
                media = {".webmanifest": "application/manifest+json", ".mjs": "text/javascript"}.get(candidate.suffix)
                return FileResponse(candidate, headers=headers, media_type=media)
            # Missing files are 404s, never the app page: the app reads /models/…/manifest.json to
            # learn which offline models this server has, and an HTML page there looks like a broken model.
            if path.startswith(("models/", "assets/")):
                raise HTTPException(status_code=404, detail="Not found")
        # Single-page app: every other path is the app itself.
        return FileResponse(index, headers={"Cache-Control": "no-cache"})
