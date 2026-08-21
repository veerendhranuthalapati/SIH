"""Model interfaces for the KISANLINK intelligence layer.

Every model type has an ABC plus a deterministic baseline implementation.
ML models can be added later behind the same interface; `safe_predict`
guarantees the app never breaks when a model is unavailable or fails.
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime


# ---------------------------------------------------------------- price ----

@dataclass
class PricePrediction:
    predicted_price_per_kg: float
    confidence: float
    trend: str
    explanation: str
    data_points: int = 0


class PriceForecastModel(ABC):
    name: str = "base"
    version: str = "0.0"

    @abstractmethod
    def predict(
        self,
        history: list[tuple[datetime, float]],  # (date, modal_price)
        crop: str,
        market: str,
        target_date: datetime,
    ) -> PricePrediction: ...


# --------------------------------------------------------------- demand ----

@dataclass
class DemandPrediction:
    predicted_demand_index: float  # 0-100
    confidence: float
    trend: str
    explanation: str


class DemandForecastModel(ABC):
    name: str = "base"
    version: str = "0.0"

    @abstractmethod
    def predict(
        self,
        historical_arrivals: list[float],
        historical_prices: list[float],
        crop: str,
        market: str,
        target_date: datetime,
    ) -> DemandPrediction: ...


# ------------------------------------------------------------- matching ----

@dataclass
class BuyerMatchPrediction:
    buyer_id: int
    buyer_name: str
    match_score: float
    explanation: str
    contributions: dict = field(default_factory=dict)


class BuyerMatchingModel(ABC):
    name: str = "base"
    version: str = "0.0"

    @abstractmethod
    def rank(
        self,
        crop: str,
        quantity_kg: float,
        quality: str,
        harvest_date: datetime,
        farmer_lat: float,
        farmer_lon: float,
        buyer_requirements: list[dict],
    ) -> list[BuyerMatchPrediction]: ...


# --------------------------------------------------------------- window ----

@dataclass
class WindowCandidate:
    start: datetime
    end: datetime
    expected_price_per_kg: float
    score: float
    demand_index: float


@dataclass
class SellingWindowPrediction:
    window_start: datetime
    window_end: datetime
    confidence: float
    score: float
    expected_price_per_kg: float
    explanation: str
    candidates: list[WindowCandidate] = field(default_factory=list)


class SellingWindowModel(ABC):
    name: str = "base"
    version: str = "0.0"

    @abstractmethod
    def recommend(
        self,
        harvest_date: datetime,
        price_forecasts_by_day: list[tuple[datetime, float, float]],
        crop: str,
        market: str,
    ) -> SellingWindowPrediction: ...


# -------------------------------------------------------------- fallback ---

def safe_predict(baseline_fn, ml_fn=None, *, model_name="unknown", on_error=None):
    """Run the ML prediction; on ANY failure fall back to the deterministic baseline.

    Returns (result, model_used:str). The application must never break because
    a model is unavailable.
    """
    if ml_fn is not None:
        try:
            return ml_fn(), f"{model_name}+baseline-fallback-safe"
        except Exception as exc:  # noqa: BLE001 - fallback is the contract
            if on_error:
                on_error(exc)
    return baseline_fn(), "baseline"
