import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.admin import router as admin_router
from app.api.auth import router as auth_router
from app.api.farmers import router as farmers_router
from app.api.markets import router as markets_router
from app.api.notifications import router as notifications_router
from app.api.orders import router as orders_router
from app.api.procurement import router as procurement_router
from app.api.recommendations import router as recommendations_router
from app.api.shipments import router as shipments_router
from app.api.v1.logistics import router as v1_logistics_router
from app.api.v1.recommendations import router as v1_recommendations_router
from app.api.voice import router as voice_router
from app.api.weather import router as weather_router
from app.config import settings
from app.database import Base, engine, ensure_schema_upgrades
from app.services.seed import seed

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(
    title=settings.app_name,
    description="AI-powered farm-to-market decision intelligence platform",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router, prefix="/api")
app.include_router(farmers_router, prefix="/api")
app.include_router(markets_router, prefix="/api")
app.include_router(recommendations_router, prefix="/api")
app.include_router(orders_router, prefix="/api")
app.include_router(procurement_router, prefix="/api")
app.include_router(shipments_router, prefix="/api")
app.include_router(notifications_router, prefix="/api")
app.include_router(admin_router, prefix="/api")
app.include_router(voice_router, prefix="/api")
app.include_router(v1_recommendations_router, prefix="/api")
app.include_router(v1_logistics_router, prefix="/api")
app.include_router(weather_router, prefix="/api")


from app.services.lbro import service as lbro_service


@app.on_event("startup")
def startup():
    lbro_service.configure()
    Base.metadata.create_all(bind=engine)
    ensure_schema_upgrades(engine)
    seed()
    logger.info("%s started", settings.app_name)


@app.get("/")
def root():
    return {
        "status": "online",
        "app": "FARM FLOW",
        "tagline": "AI-powered farm-to-market decision intelligence",
        "health": "/api/health",
        "docs": "/docs",
    }


@app.get("/health")
def health_root():
    return {"status": "ok", "app": "FARM FLOW"}


@app.get("/api/health")
def health():
    return {"status": "ok", "app": "FARM FLOW"}
