from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routes.forecast import router as forecast_router
from app.routes.recommendations import router as recommendations_router

app = FastAPI(
    title="ArtisanERP AI Service",
    description="Inventory forecasting, demand forecasting, and artisan assignment recommendations",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(forecast_router)
app.include_router(recommendations_router)


@app.get("/health")
def health_check():
    return {"status": "ok", "service": "artisan-erp-ai-service"}
