"""Feature engineering for KISANLINK price forecasting.

Builds supervised learning features from raw market price time series.
Each sample: predict the modal price for a given crop-market on a target date
using only data available before that date (no future leakage).
"""

from datetime import datetime, timedelta
import math


def build_features(
    series: list[tuple[datetime, float, float | None]],
    crop: str,
    market: str,
) -> list[dict]:
    """Build feature rows from a time series of (date, modal_price, arrivals_tons).

    Returns list of dicts with features + target (price_per_kg) for each
    date that has sufficient history.
    """
    if len(series) < 14:
        return []

    series = sorted(series, key=lambda x: x[0])
    rows = []

    for i in range(13, len(series)):
        target_date, target_price, _ = series[i]
        if target_price is None or target_price <= 0:
            continue

        hist_prices = [p for _, p, _ in series[max(0, i - 30):i]]
        hist_arrivals = [a for _, _, a in series[max(0, i - 30):i] if a is not None and a > 0]

        # Lag features
        lag_1 = series[i - 1][1] if series[i - 1][1] else 0
        lag_3 = series[i - 3][1] if i >= 3 and series[i - 3][1] else 0
        lag_7 = series[i - 7][1] if i >= 7 and series[i - 7][1] else 0
        lag_14 = series[i - 14][1] if i >= 14 and series[i - 14][1] else 0

        # Rolling statistics
        ma_7 = sum(hist_prices[-7:]) / min(7, len(hist_prices[-7:]))
        ma_14 = sum(hist_prices[-14:]) / min(14, len(hist_prices[-14:]))
        ma_30 = sum(hist_prices[-30:]) / min(30, len(hist_prices[-30:]))

        # Volatility
        if len(hist_prices[-7:]) >= 2:
            mean_7 = ma_7
            var_7 = sum((p - mean_7) ** 2 for p in hist_prices[-7:]) / len(hist_prices[-7:])
            volatility_7 = math.sqrt(var_7) / mean_7 * 100 if mean_7 > 0 else 0
        else:
            volatility_7 = 0

        # Trend
        if len(hist_prices) >= 14:
            recent_7 = sum(hist_prices[-7:]) / 7
            prior_7 = sum(hist_prices[-14:-7]) / 7
            trend_pct = (recent_7 - prior_7) / prior_7 * 100 if prior_7 > 0 else 0
        else:
            trend_pct = 0

        # Price range
        recent_prices = hist_prices[-7:]
        price_min_recent = min(recent_prices) if recent_prices else 0
        price_max_recent = max(recent_prices) if recent_prices else 0
        price_range = price_max_recent - price_min_recent

        # Arrivals features
        avg_arrivals_7 = sum(hist_arrivals[-7:]) / max(1, len(hist_arrivals[-7:])) if hist_arrivals else 0
        avg_arrivals_14 = sum(hist_arrivals[-14:]) / max(1, len(hist_arrivals[-14:])) if hist_arrivals else 0

        # Calendar features
        day_of_week = target_date.weekday()
        day_of_month = target_date.day
        month = target_date.month
        week_of_year = target_date.isocalendar()[1]

        # Encode crop and market as numeric
        crop_map = {"tomato": 0, "onion": 1, "potato": 2}
        crop_encoded = crop_map.get(crop.lower(), 0)

        market_map = {
            "bengaluru": 0, "mysuru": 1, "hubballi": 2,
            "chitradurga": 3, "davanagere": 4, "hyderabad": 5,
        }
        market_encoded = market_map.get(market.lower(), 0)

        row = {
            "target_date": target_date,
            "crop": crop,
            "market": market,
            # Target
            "price_per_kg": target_price,
            # Lag features
            "lag_1": lag_1,
            "lag_3": lag_3,
            "lag_7": lag_7,
            "lag_14": lag_14,
            # Rolling means
            "ma_7": round(ma_7, 4),
            "ma_14": round(ma_14, 4),
            "ma_30": round(ma_30, 4),
            # Volatility
            "volatility_7": round(volatility_7, 4),
            # Trend
            "trend_pct": round(trend_pct, 4),
            # Price range
            "price_min_7": round(price_min_recent, 4),
            "price_max_7": round(price_max_recent, 4),
            "price_range_7": round(price_range, 4),
            # Arrivals
            "avg_arrivals_7": round(avg_arrivals_7, 4),
            "avg_arrivals_14": round(avg_arrivals_14, 4),
            # Calendar
            "day_of_week": day_of_week,
            "day_of_month": day_of_month,
            "month": month,
            "week_of_year": week_of_year,
            # Encoded
            "crop_encoded": crop_encoded,
            "market_encoded": market_encoded,
        }
        rows.append(row)

    return rows


FEATURE_COLUMNS = [
    "lag_1", "lag_3", "lag_7", "lag_14",
    "ma_7", "ma_14", "ma_30",
    "volatility_7", "trend_pct",
    "price_min_7", "price_max_7", "price_range_7",
    "avg_arrivals_7", "avg_arrivals_14",
    "day_of_week", "day_of_month", "month", "week_of_year",
    "crop_encoded", "market_encoded",
]

TARGET_COLUMN = "price_per_kg"
