"""Tests for model interfaces, registry, evaluation metrics and explainability."""

from datetime import datetime, timedelta

from app.ai.evaluation import backtest_price_model, mae, mape, rmse
from app.ai.explain import explain_factors, factors_to_dicts
from app.ai.model_interfaces import PricePrediction, safe_predict
from app.ai.model_registry import admin_ml_stats, get_active_models, log_prediction, register_model
from app.ai.net_realization import NetRealizationResult
from app.models import MLModel


class TestMetrics:
    def test_mae(self):
        assert mae([1.0, 2.0, 3.0], [1.5, 2.5, 3.5]) == 0.5

    def test_mape(self):
        assert mape([100.0, 200.0], [110.0, 180.0]) == 10.0

    def test_rmse_penalizes_outliers(self):
        small = rmse([10, 10, 10, 10], [11, 11, 11, 11])
        outlier = rmse([10, 10, 10, 10], [11, 11, 11, 30])
        assert outlier > small * 3


class TestPriceBacktest:
    def test_backtest_measures_real_metrics(self, db_session):
        result = backtest_price_model(db_session)
        # Seeded DB has 45 days of history -> must produce measured metrics
        assert result["status"] == "measured"
        assert result["n_predictions"] > 0
        assert 0 <= result["mae"]
        assert 0 <= result["mape_pct"] < 100
        assert result["rmse"] >= result["mae"] - 1e-9


class TestSafePredict:
    def test_ml_success_used(self):
        def baseline():
            return "baseline"

        def ml():
            return "ml"

        result, used = safe_predict(baseline, ml, model_name="x")
        assert result == "ml"
        assert "fallback" in used or "safe" in used

    def test_failure_falls_back_never_raises(self):
        def baseline():
            return PricePrediction(predicted_price_per_kg=25.0, confidence=0.2, trend="stable", explanation="fb")

        def broken_ml():
            raise RuntimeError("model exploded")

        errors = []
        result, _ = safe_predict(baseline, broken_ml, model_name="x", on_error=errors.append)
        assert result.predicted_price_per_kg == 25.0
        assert len(errors) == 1

    def test_no_ml_uses_baseline(self):
        result, tag = safe_predict(lambda: "b", None)
        assert result == "b"
        assert tag == "baseline"


class TestRegistry:
    def test_register_and_stats_roundtrip(self, db_session):
        register_model(
            db_session, "price", "test_model", "9.9",
            metrics={"mae": 1.23}, dataset_version="test_ds", notes="unit test",
        )
        active = get_active_models(db_session)
        assert "price" in active
        row = db_session.query(MLModel).filter(MLModel.version == "9.9").first()
        assert row is not None
        assert row.training_date is not None

        log_prediction(db_session, "price", "test_model", "9.9", confidence=0.8)
        log_prediction(db_session, "price", "test_model", "9.9", success=False, error_text="boom")
        stats = admin_ml_stats(db_session)
        entry = next(m for m in stats["models"] if m["version"] == "9.9")
        assert entry["prediction_count"] >= 2
        assert entry["error_count"] >= 1
        assert any("boom" in e for e in entry["recent_errors"])

    def test_reregister_updates_not_duplicates(self, db_session):
        register_model(db_session, "demand", "m", "1.0", metrics={"a": 1})
        register_model(db_session, "demand", "m", "1.0", metrics={"a": 2})
        rows = db_session.query(MLModel).filter(MLModel.model_type == "demand", MLModel.version == "1.0").all()
        assert len(rows) == 1


class TestExplainability:
    def _best(self):
        return NetRealizationResult(
            market_name="Mysuru APMC", city="Mysuru",
            expected_price_per_kg=24.0, logistics_cost_per_kg=0.4,
            logistics_cost_total=600, net_realization_per_kg=23.1,
            distance_km=15.0, demand_score=70,
        )

    def test_all_five_farmer_factors_present(self):
        harvest = datetime(2026, 9, 1)
        factors = explain_factors(
            self._best(), demand_index=72, demand_trend="rising",
            price_trend="rising", price_trend_pct=4.2,
            harvest_date=harvest,
            window_start=harvest + timedelta(days=1),
            window_end=harvest + timedelta(days=3),
        )
        names = [f.factor for f in factors]
        assert names == ["Price trend", "Demand", "Distance", "Expected logistics cost", "Harvest timing"]

    def test_no_raw_model_internals_leak(self):
        factors = explain_factors(
            self._best(), demand_index=35, demand_trend="falling",
            price_trend="stable", price_trend_pct=None,
            harvest_date=datetime(2026, 9, 1), window_start=None, window_end=None,
        )
        dicts = factors_to_dicts(factors)
        text = str(dicts).lower()
        for banned in ("weight", "gradient", "feature_index", "shap", "coefficient"):
            assert banned not in text
        impacts = {d["factor"]: d["impact"] for d in dicts}
        assert impacts["Demand"] == "negative"
