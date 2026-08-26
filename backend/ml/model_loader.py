"""ML model loader for KISANLINK price forecasting.

Provides a safe interface to load and use the trained model.
Falls back to the baseline deterministic model on any failure.
"""

import json
import logging
from pathlib import Path
from datetime import datetime

logger = logging.getLogger(__name__)

_model_cache: dict | None = None


def load_price_model() -> dict | None:
    """Load the trained price model from disk. Returns None on failure."""
    global _model_cache
    if _model_cache is not None:
        return _model_cache

    try:
        import joblib
    except ImportError:
        logger.warning("joblib not installed — ML model unavailable")
        return None

    model_path = Path(__file__).resolve().parent.parent / "models" / "price_forecast_v1.joblib"
    if not model_path.exists():
        logger.warning("No trained model found at %s", model_path)
        return None

    try:
        data = joblib.load(model_path)
        _model_cache = data
        logger.info("Loaded ML price model: %s (trained %s)", data["model_name"], data["trained_at"])
        return data
    except Exception as exc:
        logger.error("Failed to load ML model: %s", exc)
        return None


def predict_with_ml(
    feature_values: list[float],
    feature_columns: list[str],
) -> float | None:
    """Run ML prediction. Returns None on any failure."""
    model_data = load_price_model()
    if model_data is None:
        return None

    try:
        import numpy as np
        model = model_data["model"]
        X = np.array([feature_values])
        pred = model.predict(X)
        return float(pred[0])
    except Exception as exc:
        logger.error("ML prediction failed: %s", exc)
        return None


def get_model_info() -> dict:
    """Return model metadata for the admin dashboard."""
    model_data = load_price_model()
    if model_data is None:
        return {"status": "not_loaded", "model_name": None}

    metrics_path = Path(__file__).resolve().parent.parent / "models" / "price_forecast_v1_metrics.json"
    metrics = {}
    if metrics_path.exists():
        with open(metrics_path) as f:
            metrics = json.load(f)

    return {
        "status": "loaded",
        "model_name": model_data.get("model_name", "unknown"),
        "trained_at": model_data.get("trained_at"),
        "n_training_samples": model_data.get("n_training_samples"),
        "features": model_data.get("feature_columns", []),
        "test_metrics": metrics.get("test_metrics", {}),
        "validation_metrics": metrics.get("validation_metrics", {}),
    }
