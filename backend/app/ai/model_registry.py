"""Model registry: versioning, prediction logging, and admin stats.

Metrics are stored only when actually measured (see evaluation.py).
"""

import json
from datetime import datetime

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import MLModel, MLPredictionLog


def register_model(
    db: Session,
    model_type: str,
    model_name: str,
    version: str,
    metrics: dict | None = None,
    dataset_version: str = "unknown",
    notes: str | None = None,
    training_date: datetime | None = None,
) -> MLModel:
    row = (
        db.query(MLModel)
        .filter(MLModel.model_type == model_type, MLModel.version == version)
        .first()
    )
    if row:
        row.model_name = model_name
        row.metrics_json = json.dumps(metrics) if metrics is not None else row.metrics_json
        row.dataset_version = dataset_version
        row.notes = notes
        row.training_date = training_date or datetime.utcnow()
    else:
        row = MLModel(
            model_type=model_type,
            model_name=model_name,
            version=version,
            metrics_json=json.dumps(metrics) if metrics else None,
            dataset_version=dataset_version,
            notes=notes,
            training_date=training_date or datetime.utcnow(),
        )
        db.add(row)
    db.commit()
    db.refresh(row)
    return row


def get_active_models(db: Session) -> dict[str, MLModel]:
    rows = db.query(MLModel).filter(MLModel.is_active.is_(True)).all()
    return {r.model_type: r for r in rows}


def log_prediction(
    db: Session | None,
    model_type: str,
    model_name: str,
    version: str,
    confidence: float | None = None,
    success: bool = True,
    error_text: str | None = None,
    latency_ms: int | None = None,
) -> None:
    """Best-effort logging — never raise into the request path."""
    if db is None:
        return
    try:
        db.add(MLPredictionLog(
            model_type=model_type,
            model_name=model_name,
            version=version,
            confidence=confidence,
            success=success,
            error_text=(error_text[:500] if error_text else None),
            latency_ms=latency_ms,
        ))
        db.commit()
    except Exception:  # noqa: BLE001
        try:
            db.rollback()
        except Exception:  # noqa: BLE001
            pass


def admin_ml_stats(db: Session) -> dict:
    models = db.query(MLModel).order_by(MLModel.model_type, MLModel.version).all()

    counts = dict(
        db.query(
            MLPredictionLog.model_type,
            func.count(MLPredictionLog.id),
        ).group_by(MLPredictionLog.model_type).all()
    )
    error_counts = dict(
        db.query(
            MLPredictionLog.model_type,
            func.count(MLPredictionLog.id),
        )
        .filter(MLPredictionLog.success.is_(False))
        .group_by(MLPredictionLog.model_type)
        .all()
    )

    out = []
    for m in models:
        confs = [
            c[0] for c in (
                db.query(MLPredictionLog.confidence)
                .filter(
                    MLPredictionLog.model_type == m.model_type,
                    MLPredictionLog.confidence.isnot(None),
                )
                .order_by(MLPredictionLog.id.desc())
                .limit(200)
                .all()
            )
        ]
        buckets = {"low(<0.5)": 0, "medium(0.5-0.75)": 0, "high(>0.75)": 0}
        for c in confs:
            if c < 0.5:
                buckets["low(<0.5)"] += 1
            elif c <= 0.75:
                buckets["medium(0.5-0.75)"] += 1
            else:
                buckets["high(>0.75)"] += 1

        recent_errors = [
            e[0] for e in (
                db.query(MLPredictionLog.error_text)
                .filter(
                    MLPredictionLog.model_type == m.model_type,
                    MLPredictionLog.success.is_(False),
                )
                .order_by(MLPredictionLog.id.desc())
                .limit(5)
                .all()
            )
        ]

        out.append({
            "model_type": m.model_type,
            "model_name": m.model_name,
            "version": m.version,
            "training_date": m.training_date.isoformat() if m.training_date else None,
            "dataset_version": m.dataset_version,
            "metrics": json.loads(m.metrics_json) if m.metrics_json else None,
            "notes": m.notes,
            "is_active": m.is_active,
            "prediction_count": counts.get(m.model_type, 0),
            "error_count": error_counts.get(m.model_type, 0),
            "confidence_distribution": buckets,
            "recent_errors": [e for e in recent_errors if e],
        })

    return {"models": out}
