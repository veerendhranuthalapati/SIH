"""AI module: Regional price forecasting.

Baseline: moving average + linear trend + monthly seasonal adjustment.
An ML model interface is provided so XGBoost/LightGBM can be swapped in later
without changing callers.
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import datetime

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


class GradientBoostedPriceModel(PriceForecastModel):
    """Reserved for XGBoost/LightGBM. Requires feature pipeline + library install."""

    name = "gbdt"

    def __init__(self) -> None:
        raise RuntimeError(
            "GradientBoostedPriceModel requires xgboost or lightgbm and a fitted "
            "feature pipeline; use BaselineMovingAverageModel for now."
        )

    def fit(self, historical_prices):  # pragma: no cover
        raise NotImplementedError

    def predict(self, target_date):  # pragma: no cover
        raise NotImplementedError


def get_forecast_model(model_name: str = "baseline", crop: str = "") -> PriceForecastModel:
    if model_name == "gbdt":
        return GradientBoostedPriceModel()
    return BaselineMovingAverageModel(crop=crop)


def forecast_price(
    historical_prices: list[tuple[datetime, float]],
    crop: str,
    market: str,
    quality: str,
    target_date: datetime,
) -> PriceForecast:
    """Baseline + moving average + linear trend + seasonal adjustment."""
    model = BaselineMovingAverageModel(crop=crop)
    model.fit(historical_prices)

    if model.data_points == 0:
        return PriceForecast(
            expected_price_per_kg=25.0,
            confidence=0.2,
            trend="stable",
            explanation=f"No price history for {crop} ({quality}) at {market}; using default estimate.",
        )

    projected_raw = model.predict(target_date)
    sf = seasonal_factor(crop, target_date)
    projected = projected_raw * sf
    trend = model.trend_label
    confidence = min(0.92, 0.35 + model.data_points * 0.04)

    explanation = (
        f"{crop} ({quality}) at {market}: 7-day avg ₹{model._ma:.2f}/kg, "
        f"trend {trend} ({model.trend_pct:+.1f}%/30d), seasonal factor ×{sf:.2f} "
        f"for {target_date.strftime('%b')}. Projected price for {target_date.date()}: ₹{projected:.2f}/kg."
    )

    return PriceForecast(
        expected_price_per_kg=round(max(projected, 1), 2),
        confidence=round(confidence, 2),
        trend=trend,
        explanation=explanation,
        seasonal_factor=round(sf, 3),
        model_name="baseline_ma_trend_seasonal",
    )
