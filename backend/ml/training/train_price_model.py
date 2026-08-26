"""Train and evaluate price forecasting models for KISANLINK.

Usage:
    cd backend && python -m ml.training.train_price_model

Produces:
    ml/models/price_forecast_v1.joblib  — serialized model
    ml/models/price_forecast_v1_metrics.json — evaluation metrics
    Console output with comparison table
"""

import json
import os
import sys
import time
from datetime import datetime
from pathlib import Path

import joblib
import numpy as np

# Add backend to path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))

from app.database import SessionLocal, engine, Base
from app.models import Market, MarketPrice
from ml.features import build_features, FEATURE_COLUMNS, TARGET_COLUMN


def load_data_from_db() -> list[dict]:
    """Extract all market price series from the database and build features."""
    db = SessionLocal()
    try:
        markets = db.query(Market).all()
        all_rows = []

        for market in markets:
            prices = (
                db.query(MarketPrice)
                .filter(MarketPrice.market_id == market.id)
                .order_by(MarketPrice.recorded_date)
                .all()
            )

            by_crop: dict[str, list] = {}
            for p in prices:
                by_crop.setdefault(p.crop_name, []).append(p)

            for crop, series in by_crop.items():
                ts = [(r.recorded_date, r.price_per_kg, r.arrivals_tons) for r in series]
                rows = build_features(ts, crop, market.city)
                all_rows.extend(rows)

        return all_rows
    finally:
        db.close()


def chronological_split(rows: list[dict], train_ratio: float = 0.7, val_ratio: float = 0.15):
    """Split by time — no future leakage."""
    rows = sorted(rows, key=lambda r: r["target_date"])
    n = len(rows)
    train_end = int(n * train_ratio)
    val_end = int(n * (train_ratio + val_ratio))

    train = rows[:train_end]
    val = rows[train_end:val_end]
    test = rows[val_end:]
    return train, val, test


def evaluate(y_true, y_pred, label: str) -> dict:
    y_true = np.array(y_true)
    y_pred = np.array(y_pred)
    mae = float(np.mean(np.abs(y_true - y_pred)))
    rmse = float(np.sqrt(np.mean((y_true - y_pred) ** 2)))
    nonzero = y_true > 0
    mape = float(np.mean(np.abs((y_true[nonzero] - y_pred[nonzero]) / y_true[nonzero])) * 100) if nonzero.any() else 0

    # Baseline: predict previous value (shifted by 1)
    naive_pred = np.roll(y_true, 1)
    naive_pred[0] = y_true[0]
    naive_mae = float(np.mean(np.abs(y_true[1:] - naive_pred[1:])))
    naive_rmse = float(np.sqrt(np.mean((y_true[1:] - naive_pred[1:]) ** 2)))
    naive_nonzero = y_true[1:] > 0
    naive_mape = float(np.mean(np.abs((y_true[1:][naive_nonzero] - naive_pred[1:][naive_nonzero]) / y_true[1:][naive_nonzero])) * 100) if naive_nonzero.any() else 0

    return {
        "label": label,
        "mae": round(mae, 4),
        "rmse": round(rmse, 4),
        "mape_pct": round(mape, 2),
        "naive_mae": round(naive_mae, 4),
        "naive_rmse": round(naive_rmse, 4),
        "naive_mape_pct": round(naive_mape, 2),
        "improvement_vs_naive_mae_pct": round((naive_mae - mae) / naive_mae * 100, 1) if naive_mae > 0 else 0,
        "n_samples": len(y_true),
    }


def train():
    print("=" * 70)
    print("KISANLINK Price Forecasting — Model Training Pipeline")
    print("=" * 70)

    # 1. Load data
    print("\n[1/5] Loading data from database...")
    rows = load_data_from_db()
    print(f"  Total feature rows: {len(rows)}")
    if len(rows) < 50:
        print("  ERROR: Insufficient data. Need at least 50 rows.")
        return

    # 2. Split
    print("\n[2/5] Chronological train/val/test split (70/15/15)...")
    train, val, test = chronological_split(rows)
    print(f"  Train: {len(train)} rows (up to {max(r['target_date'] for r in train).date()})")
    print(f"  Val:   {len(val)} rows ({min(r['target_date'] for r in val).date()} to {max(r['target_date'] for r in val).date()})")
    print(f"  Test:  {len(test)} rows ({min(r['target_date'] for r in test).date()} to {max(r['target_date'] for r in test).date()})")

    def X_y(data):
        X = np.array([[r[f] for f in FEATURE_COLUMNS] for r in data])
        y = np.array([r[TARGET_COLUMN] for r in data])
        return X, y

    X_train, y_train = X_y(train)
    X_val, y_val = X_y(val)
    X_test, y_test = X_y(test)

    # 3. Train models
    print("\n[3/5] Training candidate models...")
    from sklearn.linear_model import Ridge
    from sklearn.ensemble import RandomForestRegressor, GradientBoostingRegressor
    from sklearn.preprocessing import StandardScaler

    scaler = StandardScaler()
    X_train_s = scaler.fit_transform(X_train)
    X_val_s = scaler.transform(X_val)
    X_test_s = scaler.transform(X_test)

    candidates = {
        "Ridge (alpha=1.0)": Ridge(alpha=1.0),
        "Random Forest (n=100)": RandomForestRegressor(n_estimators=100, max_depth=8, random_state=42, n_jobs=-1),
        "Gradient Boosting (n=100)": GradientBoostingRegressor(n_estimators=100, max_depth=4, learning_rate=0.1, random_state=42),
    }

    # Try XGBoost
    try:
        from xgboost import XGBRegressor
        candidates["XGBoost (n=100)"] = XGBRegressor(
            n_estimators=100, max_depth=4, learning_rate=0.1,
            random_state=42, verbosity=0, n_jobs=-1,
        )
    except ImportError:
        print("  XGBoost not available, skipping.")

    results = {}
    models = {}

    for name, model in candidates.items():
        t0 = time.time()
        use_scaled = "Ridge" in name
        Xtr = X_train_s if use_scaled else X_train
        Xvl = X_val_s if use_scaled else X_val

        model.fit(Xtr, y_train)
        pred_val = model.predict(Xvl)
        elapsed = time.time() - t0

        ev = evaluate(y_val, pred_val, name)
        ev["train_time_sec"] = round(elapsed, 3)
        results[name] = ev
        models[name] = (model, use_scaled)
        print(f"  {name:35s}  MAE={ev['mae']:.3f}  RMSE={ev['rmse']:.3f}  MAPE={ev['mape_pct']:.1f}%  (+{ev['improvement_vs_naive_mae_pct']:.1f}% vs naive)  [{elapsed:.2f}s]")

    # 4. Select best on validation MAE
    print("\n[4/5] Selecting best model on validation MAE...")
    best_name = min(results, key=lambda k: results[k]["mae"])
    best_model, best_scaled = models[best_name]
    print(f"  Winner: {best_name}")

    # 5. Final evaluation on test set
    print("\n[5/5] Final evaluation on held-out test set...")
    Xte = X_test_s if best_scaled else X_test
    pred_test = best_model.predict(Xte)
    test_metrics = evaluate(y_test, pred_test, f"{best_name} (test)")
    print(f"  Test MAE:  {test_metrics['mae']:.4f}")
    print(f"  Test RMSE: {test_metrics['rmse']:.4f}")
    print(f"  Test MAPE: {test_metrics['mape_pct']:.2f}%")
    print(f"  vs Naive MAE improvement: {test_metrics['improvement_vs_naive_mae_pct']:.1f}%")

    # Save model and metrics
    model_dir = Path(__file__).resolve().parent.parent / "models"
    model_dir.mkdir(parents=True, exist_ok=True)

    model_path = model_dir / "price_forecast_v1.joblib"
    scaler_path = model_dir / "price_forecast_v1_scaler.joblib"

    joblib.dump({
        "model": best_model,
        "model_name": best_name,
        "feature_columns": FEATURE_COLUMNS,
        "trained_at": datetime.utcnow().isoformat(),
        "n_training_samples": len(train),
        "use_scaler": best_scaled,
    }, model_path)

    if best_scaled:
        joblib.dump(scaler, scaler_path)

    metrics = {
        "model_name": best_name,
        "trained_at": datetime.utcnow().isoformat(),
        "dataset": "seed_demo_2026-08",
        "n_total_rows": len(rows),
        "n_train": len(train),
        "n_val": len(val),
        "n_test": len(test),
        "split_method": "chronological_70_15_15",
        "features": FEATURE_COLUMNS,
        "validation_metrics": results[best_name],
        "test_metrics": test_metrics,
        "all_model_comparison": results,
    }

    metrics_path = model_dir / "price_forecast_v1_metrics.json"
    with open(metrics_path, "w") as f:
        json.dump(metrics, f, indent=2, default=str)

    print(f"\n  Model saved: {model_path}")
    print(f"  Metrics saved: {metrics_path}")

    # Summary table
    print("\n" + "=" * 70)
    print("MODEL COMPARISON (Validation Set)")
    print("=" * 70)
    print(f"{'Model':35s} {'MAE':>8s} {'RMSE':>8s} {'MAPE%':>8s} {'vs Naive':>10s}")
    print("-" * 70)
    for name, m in sorted(results.items(), key=lambda x: x[1]["mae"]):
        marker = " <-- BEST" if name == best_name else ""
        print(f"{name:35s} {m['mae']:8.4f} {m['rmse']:8.4f} {m['mape_pct']:8.2f} {m['improvement_vs_naive_mae_pct']:9.1f}%{marker}")
    print("-" * 70)
    print(f"{'Naive (previous value)':35s} {results[best_name]['naive_mae']:8.4f} {results[best_name]['naive_rmse']:8.4f} {results[best_name]['naive_mape_pct']:8.2f}")

    print(f"\n  Test set ({best_name}):")
    print(f"    MAE:  {test_metrics['mae']:.4f}")
    print(f"    RMSE: {test_metrics['rmse']:.4f}")
    print(f"    MAPE: {test_metrics['mape_pct']:.2f}%")
    print(f"    Improvement over naive: {test_metrics['improvement_vs_naive_mae_pct']:.1f}%")
    print("=" * 70)

    return metrics


if __name__ == "__main__":
    # Ensure database is seeded
    from app.services.seed import seed
    seed()
    train()
