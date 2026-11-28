from fastapi import APIRouter

from app.api.routes import demo, meta, profile, rides, safety, translate

api_router = APIRouter(prefix="/api")
for module in (meta, translate, profile, rides, safety, demo):
    api_router.include_router(module.router)
