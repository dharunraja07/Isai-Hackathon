import re
from typing import Iterable, Set
import pandas as pd


def tokenize_text(text: str) -> Set[str]:
    if not text:
        return set()
    return {tok for tok in re.findall(r"[a-z0-9]+", text.lower()) if len(tok) > 2}


def build_monthly_order_dataframe(orders: Iterable[dict]) -> pd.DataFrame:
    rows = list(orders)
    if not rows:
        return pd.DataFrame(columns=["month", "total_amount", "total_quantity", "order_count"])

    df = pd.DataFrame(rows)
    df["order_date"] = pd.to_datetime(df["order_date"], errors="coerce", utc=True)
    df = df.dropna(subset=["order_date"])
    if df.empty:
        return pd.DataFrame(columns=["month", "total_amount", "total_quantity", "order_count"])

    df["period"] = df["order_date"].dt.tz_localize(None).dt.to_period("M")
    grouped = (
        df.groupby("period", as_index=False)
        .agg(
            total_amount=("total_amount", "sum"),
            total_quantity=("total_quantity", "sum"),
            order_count=("period", "count"),
        )
        .sort_values("period")
    )

    full_periods = pd.period_range(
        start=grouped["period"].min(), end=grouped["period"].max(), freq="M"
    )
    grouped = (
        grouped.set_index("period")
        .reindex(full_periods, fill_value=0)
        .rename_axis("period")
        .reset_index()
    )
    grouped["month"] = grouped["period"].astype(str)
    return grouped[["month", "total_amount", "total_quantity", "order_count"]]
