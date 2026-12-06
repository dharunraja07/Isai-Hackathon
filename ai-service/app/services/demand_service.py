import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression

from app.schemas.forecast_schema import (
    ArtisanRecommendationRequest,
    DemandForecastRequest,
)
from app.utils.preprocessing import build_monthly_order_dataframe, tokenize_text


def generate_demand_forecast(payload: DemandForecastRequest) -> dict:
    raw_orders = [o.model_dump() for o in payload.orders]
    monthly_df = build_monthly_order_dataframe(raw_orders)

    historical_points = [
        {
            "month": row["month"],
            "total_amount": round(float(row["total_amount"]), 2),
            "total_quantity": round(float(row["total_quantity"]), 2),
            "order_count": int(row["order_count"]),
        }
        for _, row in monthly_df.iterrows()
    ]

    if monthly_df.empty:
        return {
            "sufficient_data": False,
            "method": "No historical data",
            "limitation_message": (
                "No historical orders are available yet. Create confirmed orders to generate "
                "baseline and machine-learning demand forecasts."
            ),
            "historical": [],
            "forecast": [],
        }

    last_period = pd.Period(monthly_df["month"].iloc[-1], freq="M")
    future_months = [str(last_period + i + 1) for i in range(payload.forecast_months)]

    if len(monthly_df) < 3:
        avg_amount = float(monthly_df["total_amount"].mean())
        avg_qty = float(monthly_df["total_quantity"].mean())
        forecast = [
            {
                "month": m,
                "predicted_amount": round(avg_amount, 2),
                "predicted_quantity": round(avg_qty, 2),
            }
            for m in future_months
        ]
        return {
            "sufficient_data": False,
            "method": "Moving-average baseline",
            "limitation_message": (
                f"Only {len(monthly_df)} monthly period(s) of order history exist. At least 3 "
                "months of historical data are required for Scikit-learn trend regression, so a "
                "baseline monthly average is shown instead."
            ),
            "historical": historical_points,
            "forecast": forecast,
        }

    x_train = np.arange(len(monthly_df)).reshape(-1, 1)
    y_amount = monthly_df["total_amount"].to_numpy(dtype=float)
    y_qty = monthly_df["total_quantity"].to_numpy(dtype=float)

    amount_model = LinearRegression().fit(x_train, y_amount)
    qty_model = LinearRegression().fit(x_train, y_qty)

    x_future = np.arange(len(monthly_df), len(monthly_df) + payload.forecast_months).reshape(-1, 1)
    pred_amounts = np.maximum(0.0, amount_model.predict(x_future))
    pred_qtys = np.maximum(0.0, qty_model.predict(x_future))

    forecast = [
        {
            "month": future_months[idx],
            "predicted_amount": round(float(pred_amounts[idx]), 2),
            "predicted_quantity": round(float(pred_qtys[idx]), 2),
        }
        for idx in range(payload.forecast_months)
    ]

    return {
        "sufficient_data": True,
        "method": "Scikit-learn LinearRegression",
        "limitation_message": (
            f"Trend fitted on {len(monthly_df)} historical month(s). Forecast accuracy improves as "
            "more seasonal order history accumulates."
        ),
        "historical": historical_points,
        "forecast": forecast,
    }


def generate_artisan_recommendations(payload: ArtisanRecommendationRequest) -> dict:
    product_tokens = tokenize_text(
        f"{payload.product_name} {payload.product_category} {payload.product_description}"
    )

    active_artisans = [a for a in payload.artisans if a.is_active]
    max_completed = max((a.historical_completed_units for a in active_artisans), default=1.0) or 1.0

    attendance_weights = {
        "Present": 1.0,
        "Half-day": 0.6,
        "Leave": 0.25,
        "Absent": 0.15,
    }

    scored = []
    for artisan in active_artisans:
        skill_tokens = tokenize_text(" ".join(artisan.skills))
        if product_tokens and skill_tokens:
            overlap = len(product_tokens.intersection(skill_tokens))
            skill_score = min(1.0, overlap / max(1, min(len(product_tokens), len(skill_tokens))))
        elif skill_tokens:
            skill_score = 0.35
        else:
            skill_score = 0.2

        workload_score = max(0.0, 1.0 - min(1.0, artisan.current_pending_units / 150.0))
        availability_score = attendance_weights.get(artisan.recent_attendance_status or "", 0.8)
        experience_score = min(1.0, artisan.historical_completed_units / max_completed)

        total_score = round(
            (
                skill_score * 0.40
                + workload_score * 0.25
                + availability_score * 0.20
                + experience_score * 0.15
            )
            * 100,
            1,
        )

        capacity_suggestion = max(1, int(round(max(10.0, 60.0 - artisan.current_pending_units))))
        recommended_qty = min(payload.remaining_quantity, capacity_suggestion)

        reasons = []
        if skill_score >= 0.5:
            reasons.append("Strong skill match")
        if artisan.current_pending_units == 0:
            reasons.append("No pending backlog")
        elif artisan.current_pending_units > 60:
            reasons.append(f"{int(artisan.current_pending_units)} units already pending")
        if artisan.recent_attendance_status == "Present":
            reasons.append("Marked Present recently")
        if artisan.historical_completed_units > 0:
            reasons.append(f"{int(artisan.historical_completed_units)} historical units completed")

        scored.append(
            {
                "artisan_id": artisan.id,
                "name": artisan.name,
                "skills": artisan.skills,
                "payment_type": artisan.payment_type,
                "current_pending_units": artisan.current_pending_units,
                "historical_completed_units": artisan.historical_completed_units,
                "recent_attendance_status": artisan.recent_attendance_status or "No recent log",
                "match_score": total_score,
                "recommended_quantity": recommended_qty,
                "reasons": reasons or ["Available active artisan"],
            }
        )

    scored.sort(key=lambda item: item["match_score"], reverse=True)

    return {
        "requires_manager_approval": True,
        "remaining_quantity": payload.remaining_quantity,
        "recommendations": scored,
    }
