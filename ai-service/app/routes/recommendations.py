from fastapi import APIRouter
from app.schemas.forecast_schema import ArtisanRecommendationRequest
from app.services.demand_service import generate_artisan_recommendations

router = APIRouter(prefix="/recommendations", tags=["Recommendations"])


@router.post("/artisans")
def recommend_artisans(payload: ArtisanRecommendationRequest):
    return generate_artisan_recommendations(payload)
