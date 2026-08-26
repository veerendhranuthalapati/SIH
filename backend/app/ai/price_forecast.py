"""AI module: Regional price forecasting.

Combines:
  1. Trained ML model (Random Forest on lag/rolling/calendar features)
  2. Deterministic baseline fallback (moving average + trend + seasonal)

If the ML model fails or is unavailable, the baseline is used transparently.
The caller never needs to know which model produced the prediction.
"""

import logging
import math
from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import datetime

logger = logging.getLogger(__name__)

# Monthly seasonal indices per crop (1.0 = average month). Demo calibration,
# replace with fitted values once real AGMARKNET history is ingested.
MONTHLY_SEASONALITY: dict[str, list[float]] = {
    "tomato": [1.06, 1.10, 1.14, 1.12, 1.02, 0.92, 0.86, 0.92, 1.02, 1.08, 1.10, 1.04],
    "onion": [0.94, 0.92, 0.96, 1.04, 1.12, 1.16, 1.10, 1.00, 0.92, 0.90, 0.92, 0.96],
    "potato": [1.02, 1.00, 0.98, 0.96, 0.98, 1.04, 1.08, 1.06, 1.00, 0.96, 0.98, 1.04],
    "carrot": [1.04, 1.02, 0.98, 0.94, 0.92, 0.96, 1.02, 1.08, 1.12, 1.10, 1.06, 1.04],
}
DEFAULT_SEASONALITY = [1.0] * 12


def seasonal_factor(crop: str, target_date: datetime) -> float:
    idx = MONTHLY_SEASONALITY.get(crop.lower().strip(), DEFAULT_SEASONALITY)
    return idx[target_date.month - 1]


@dataclass
class PriceForecast:
    expected_price_per_kg: float
    confidence: float
    trend: str
    explanation: str
    seasonal_factor: float = 1.0
    model_name: str = "baseline_ma_trend_seasonal"


class PriceForecastModel(ABC):
    """Interface for pluggable forecasting models (baseline today, ML later)."""

    name: str = "base"

    @abstractmethod
    def fit(self, historical_prices: list[tuple[datetime, float]]) -> None: ...

    @abstractmethod
    def predict(self, target_date: datetime) -> float: ...


class BaselineMovingAverageModel(PriceForecastModel):
    """Moving average + recent-trend drift. Deterministic and explainable."""

    name = "baseline_ma_trend"

    def __init__(self, crop: str = "") -> None:
        self.crop = crop
        self._ma = 25.0
        self._daily_drift = 0.0
        self._last_date: datetime | None = None
        self._n = 0

    def fit(self, historical_prices: list[tuple[datetime, float]]) -> None:
        if not historical_prices:
            self._ma, self._daily_drift, self._n = 25.0, 0.0, 0
            return
        prices = [p for _, p in sorted(historical_prices, key=lambda x: x[0])]
        n = len(prices)
        window = min(7, n)
        self._ma = sum(prices[-window:]) / window
        if n >= 6:
            recent = sum(prices[-3:]) / 3
            prior = sum(prices[-6:-3]) / 3
            trend_pct = (recent - prior) / prior * 100 if prior > 0 else 0
        else:
            trend_pct = 0
        self._daily_drift = trend_pct / 100 / 30
        self._last_date = max(d for d, _ in historical_prices)
        self._n = n

    def predict(self, target_date: datetime) -> float:
        days_ahead = max(0, (target_date - self._last_date).days) if self._last_date else 0
        return max(self._ma * (1 + self._daily_drift * days_ahead), 1)

    @property
    def trend_label(self) -> str:
        pct = self._daily_drift * 30 * 100
        if pct > 3:
            return "rising"
        if pct < -3:
            return "falling"
        return "stable"

    @property
    def trend_pct(self) -> float:
        return round(self._daily_drift * 30 * 100, 1)

    @property
    def data_points(self) -> int:
        return self._n


def get_forecast_model(model_name: str = "baseline", crop: str = "") -> PriceForecastModel:
    return BaselineMovingAverageModel(crop=crop)


def _build_ml_features(
    historical_prices: list[tuple[datetime, float]],
    historical_arrivals: list[float] | None,
    crop: str,
    market: str,
    target_date: datetime,
) -> list[float] | None:
    """Build the 20-feature vector expected by the trained ML model.

    Returns None if insufficient history.
    """
    if len(historical_prices) < 14:
        return None

    sorted_prices = sorted(historical_prices, key=lambda x: x[0])
    prices = [p for _, p in sorted_prices]

    # Lag features
    lag_1 = prices[-1] if len(prices) >= 1 else 0
    lag_3 = prices[-3] if len(prices) >= 3 else 0
    lag_7 = prices[-7] if len(prices) >= 7 else 0
    lag_14 = prices[-14] if len(prices) >= 14 else 0

    # Rolling means
    ma_7 = sum(prices[-7:]) / min(7, len(prices[-7:]))
    ma_14 = sum(prices[-14:]) / min(14, len(prices[-14:]))
    ma_30 = sum(prices[-30:]) / min(30, len(prices[-30:])) if len(prices) >= 30 else ma_14

    # Volatility
    recent_7 = prices[-7:]
    if len(recent_7) >= 2:
        variance = sum((p - ma_7) ** 2 for p in recent_7) / len(recent_7)
        volatility_7 = math.sqrt(variance) / ma_7 * 100 if ma_7 > 0 else 0
    else:
        volatility_7 = 0

    # Trend
    if len(prices) >= 14:
        recent_avg = sum(prices[-7:]) / 7
        prior_avg = sum(prices[-14:-7]) / 7
        trend_pct = (recent_avg - prior_avg) / prior_avg * 100 if prior_avg > 0 else 0
    else:
        trend_pct = 0

    # Price range
    price_min_7 = min(recent_7)
    price_max_7 = max(recent_7)
    price_range_7 = price_max_7 - price_min_7

    # Arrivals
    if historical_arrivals:
        valid_arrivals = [a for a in historical_arrivals[-14:] if a is not None and a > 0]
        valid_arrivals_7 = [a for a in historical_arrivals[-7:] if a is not None and a > 0]
        avg_arrivals_7 = sum(valid_arrivals_7) / max(1, len(valid_arrivals_7)) if valid_arrivals_7 else 10
        avg_arrivals_14 = sum(valid_arrivals) / max(1, len(valid_arrivals)) if valid_arrivals else 10
    else:
        avg_arrivals_7 = 10.0
        avg_arrivals_14 = 10.0

    # Calendar
    day_of_week = target_date.weekday()
    day_of_month = target_date.day
    month = target_date.month
    week_of_year = target_date.isocalendar()[1]

    # Encoded
    crop_map = {"tomato": 0, "onion": 1, "potato": 2}
    crop_encoded = crop_map.get(crop.lower(), 0)
    market_map = {
        "bengaluru": 0, "mysuru": 1, "hubballi": 2,
        "chitradurga": 3, "davanagere": 4, "hyderabad": 5,
    }
    market_encoded = market_map.get(market.lower(), 0)

    return [
        lag_1, lag_3, lag_7, lag_14,
        ma_7, ma_14, ma_30,
        volatility_7, trend_pct,
        price_min_7, price_max_7, price_range_7,
        avg_arrivals_7, avg_arrivals_14,
        day_of_week, day_of_month, month, week_of_year,
        crop_encoded, market_encoded,
    ]


def forecast_price(
    historical_prices: list[tuple[datetime, float]],
    crop: str,
    market: str,
    quality: str,
    target_date: datetime,
    historical_arrivals: list[float] | None = None,
) -> PriceForecast:
    """Forecast price using ML model with deterministic baseline fallback.

    If the trained ML model is available and features can be constructed,
    the ML prediction is used. On any failure, the baseline MA+trend+seasonal
    model is used transparently.
    """
    # --- Baseline (always computed as fallback) ---
    baseline = BaselineMovingAverageModel(crop=crop)
    baseline.fit(historical_prices)

    if baseline.data_points == 0:
        return PriceForecast(
            expected_price_per_kg=25.0,
            confidence=0.2,
            trend="stable",
            explanation=f"No price history for {crop} ({quality}) at {market}; using default estimate.",
            model_name="default_fallback",
        )

    baseline_projected = baseline.predict(target_date)
    sf = seasonal_factor(crop, target_date)
    baseline_value = baseline_projected * sf
    trend = baseline.trend_label
    confidence = min(0.92, 0.35 + baseline.data_points * 0.04)

    # --- ML prediction attempt ---
    ml_price = None
    ml_model_name = None
    try:
        from ml.model_loader import predict_with_ml, load_price_model

        model_data = load_price_model()
        if model_data is not None:
            features = _build_ml_features(
                historical_prices, historical_arrivals, crop, market, target_date,
            )
            if features is not None:
                import numpy as np
                X = np.array([features])
                pred = model_data["model"].predict(X)
                ml_price = float(pred[0])
                ml_model_name = model_data.get("model_name", "ml_rf_v1")
    except Exception as exc:
        logger.debug("ML model unavailable, using baseline: %s", exc)

    # --- Combine or fallback ---
    if ml_price is not None and ml_price > 0:
        # ML prediction available — use it
        final_price = round(max(ml_price, 1), 2)
        confidence = min(0.95, confidence + 0.1)
        explanation = (
            f"{crop} ({quality}) at {market}: predicted ₹{final_price}/kg by ML model "
            f"({ml_model_name}). Trend: {trend} ({baseline.trend_pct:+.1f}%/30d), "
            f"seasonal factor ×{sf:.2f} for {target_date.strftime('%b')}."
        )
        used_model = f"ml_{ml_model_name}"
    else:
        # Baseline fallback
        final_price = round(max(baseline_value, 1), 2)
        explanation = (
            f"{crop} ({quality}) at {market}: 7-day avg ₹{baseline._ma:.2f}/kg, "
            f"trend {trend} ({baseline.trend_pct:+.1f}%/30d), seasonal factor ×{sf:.2f} "
            f"for {target_date.strftime('%b')}. Projected price for {target_date.date()}: ₹{final_price}/kg."
        )
        used_model = "baseline_ma_trend_seasonal"

    return PriceForecast(
        expected_price_per_kg=final_price,
        confidence=round(confidence, 2),
        trend=trend,
        explanation=explanation,
        seasonal_factor=round(sf, 3),
        model_name=used_model,
    )
