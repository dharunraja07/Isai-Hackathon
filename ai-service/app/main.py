import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routes.forecast import router as forecast_router
from app.routes.recommendations import router as recommendations_router

app = FastAPI(
    title="ArtisanERP AI Service",
    description="Inventory forecasting, demand forecasting, and artisan assignment recommendations",
    version="1.0.0",
)

allowed_origins = [
    origin.strip()
    for origin in os.getenv(
        "ALLOWED_ORIGINS", "http://localhost:5000,http://127.0.0.1:5000,http://localhost:5173"
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "Authorization"],
)

app.include_router(forecast_router)
app.include_router(recommendations_router)


@app.api_route("/health", methods=["GET", "HEAD"])
def health_check():
    return {"status": "ok", "service": "artisan-erp-ai-service"}
