from fastapi import APIRouter
from app.schemas.forecast_schema import (
    DemandForecastRequest,
    InventoryForecastRequest,
)
from app.services.demand_service import generate_demand_forecast
from app.services.inventory_service import generate_inventory_forecast

router = APIRouter(prefix="/forecast", tags=["Forecasting"])


@router.post("/inventory")
def forecast_inventory(payload: InventoryForecastRequest):
    return generate_inventory_forecast(payload)


@router.post("/demand")
def forecast_demand(payload: DemandForecastRequest):
    return generate_demand_forecast(payload)
