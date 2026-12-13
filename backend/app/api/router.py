from fastapi import APIRouter

from app.api.routes import guide, meta, navigation, profile, rides, safety, track, translate, voice

api_router = APIRouter(prefix="/api")
for module in (meta, translate, profile, rides, safety, track, navigation, voice, guide):
    api_router.include_router(module.router)
