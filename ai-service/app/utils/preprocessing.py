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

    df["month"] = df["order_date"].dt.tz_localize(None).dt.to_period("M").astype(str)
    grouped = (
        df.groupby("month", as_index=False)
        .agg(
            total_amount=("total_amount", "sum"),
            total_quantity=("total_quantity", "sum"),
            order_count=("month", "count"),
        )
        .sort_values("month")
        .reset_index(drop=True)
    )
    return grouped
