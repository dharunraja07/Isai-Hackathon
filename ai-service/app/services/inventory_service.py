from collections import defaultdict
from app.schemas.forecast_schema import InventoryForecastRequest


def generate_inventory_forecast(payload: InventoryForecastRequest) -> dict:
    consumed_by_mat = defaultdict(float)
    for rec in payload.consumption_history:
        consumed_by_mat[rec.material_id] += float(rec.quantity)

    upcoming_by_mat = defaultdict(float)
    for req in payload.upcoming_demand:
        upcoming_by_mat[req.material_id] += float(req.required_quantity)

    predictions = []
    at_risk_count = 0

    for mat in payload.materials:
        total_consumed = consumed_by_mat.get(mat.id, 0.0)
        upcoming_req = upcoming_by_mat.get(mat.id, 0.0)

        historical_daily_usage = round(total_consumed / payload.lookback_days, 3)
        upcoming_daily_demand = round(upcoming_req / payload.target_buffer_days, 3)
        effective_daily_usage = round(max(historical_daily_usage, upcoming_daily_demand), 3)

        if effective_daily_usage > 0:
            days_until_depletion = round(mat.available_stock / effective_daily_usage, 1)
        else:
            days_until_depletion = None

        target_stock = effective_daily_usage * payload.target_buffer_days + mat.minimum_stock
        if upcoming_req > mat.available_stock:
            target_stock = max(target_stock, upcoming_req + mat.minimum_stock)

        suggested_reorder = round(max(0.0, target_stock - mat.available_stock), 2)

        if mat.available_stock <= mat.minimum_stock or (
            days_until_depletion is not None and days_until_depletion <= 7
        ):
            risk_level = "Critical"
            at_risk_count += 1
        elif (
            days_until_depletion is not None and days_until_depletion <= payload.target_buffer_days
        ) or suggested_reorder > 0:
            risk_level = "Warning"
            at_risk_count += 1
        else:
            risk_level = "Healthy"

        predictions.append(
            {
                "material_id": mat.id,
                "name": mat.name,
                "category": mat.category,
                "unit": mat.unit,
                "available_stock": mat.available_stock,
                "minimum_stock": mat.minimum_stock,
                "historical_daily_usage": historical_daily_usage,
                "upcoming_production_demand": round(upcoming_req, 2),
                "effective_daily_usage": effective_daily_usage,
                "estimated_days_until_depletion": days_until_depletion,
                "suggested_reorder_quantity": suggested_reorder,
                "estimated_reorder_cost": round(suggested_reorder * mat.unit_cost, 2),
                "risk_level": risk_level,
            }
        )

    risk_priority = {"Critical": 0, "Warning": 1, "Healthy": 2}
    predictions.sort(
        key=lambda x: (
            risk_priority.get(x["risk_level"], 3),
            x["estimated_days_until_depletion"]
            if x["estimated_days_until_depletion"] is not None
            else 999999,
        )
    )

    return {
        "method": "Transparent consumption-rate and production-demand projection",
        "lookback_days": payload.lookback_days,
        "target_buffer_days": payload.target_buffer_days,
        "summary": {
            "total_materials_analyzed": len(predictions),
            "materials_at_risk": at_risk_count,
        },
        "predictions": predictions,
    }
