from fastapi import APIRouter

from app.api.routes import meta, navigation, profile, rides, safety, track, translate

api_router = APIRouter(prefix="/api")
for module in (meta, translate, profile, rides, safety, track, navigation):
    api_router.include_router(module.router)
