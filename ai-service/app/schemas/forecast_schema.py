from typing import List, Optional
from pydantic import BaseModel, Field


class MaterialInput(BaseModel):
    id: str
    name: str
    category: str = ""
    unit: str
    available_stock: float = Field(ge=0)
    minimum_stock: float = Field(ge=0)
    unit_cost: float = Field(ge=0)


class ConsumptionRecord(BaseModel):
    material_id: str
    quantity: float = Field(ge=0)
    created_at: str


class UpcomingDemandRecord(BaseModel):
    material_id: str
    required_quantity: float = Field(ge=0)
    expected_end_date: Optional[str] = None


class InventoryForecastRequest(BaseModel):
    materials: List[MaterialInput]
    consumption_history: List[ConsumptionRecord] = []
    upcoming_demand: List[UpcomingDemandRecord] = []
    lookback_days: int = Field(default=30, ge=1, le=365)
    target_buffer_days: int = Field(default=14, ge=1, le=90)


class HistoricalOrderPoint(BaseModel):
    order_date: str
    total_amount: float = Field(ge=0)
    total_quantity: float = Field(ge=0)


class DemandForecastRequest(BaseModel):
    orders: List[HistoricalOrderPoint]
    forecast_months: int = Field(default=3, ge=1, le=12)


class ArtisanInput(BaseModel):
    id: str
    name: str
    skills: List[str] = []
    payment_type: str = "Piece-rate"
    is_active: bool = True
    current_pending_units: float = Field(default=0, ge=0)
    historical_completed_units: float = Field(default=0, ge=0)
    recent_attendance_status: Optional[str] = None


class ArtisanRecommendationRequest(BaseModel):
    product_name: str
    product_category: str = ""
    product_description: str = ""
    remaining_quantity: int = Field(ge=1)
    artisans: List[ArtisanInput]
