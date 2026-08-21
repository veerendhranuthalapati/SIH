import json

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_roles
from app.models import Order, RecommendationLog, Shipment, User, UserRole
from app.schemas import AdminStats

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/stats", response_model=AdminStats)
def admin_stats(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(UserRole.ADMIN)),
):
    users = db.query(User).count()
    farmers = db.query(User).filter(User.role == UserRole.FARMER).count()
    orders = db.query(Order).count()
    revenue = sum(o.total_amount for o in db.query(Order).all())
    from app.models import ProcurementRequest

    open_proc = db.query(ProcurementRequest).filter(ProcurementRequest.status == "open").count()
    recs = db.query(RecommendationLog).count()
    return AdminStats(
        total_users=users,
        total_farmers=farmers,
        total_orders=orders,
        total_revenue=round(revenue, 2),
        open_procurements=open_proc,
        recent_recommendations=recs,
    )


@router.get("/recommendations")
def list_recommendations(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(UserRole.ADMIN)),
):
    logs = db.query(RecommendationLog).order_by(RecommendationLog.created_at.desc()).limit(20).all()
    return [
        {
            "id": l.id,
            "crop_name": l.crop_name,
            "quantity_kg": l.quantity_kg,
            "recommended_market": l.recommended_market,
            "expected_net_per_kg": l.expected_net_per_kg,
            "confidence": l.confidence,
            "explanation": l.explanation,
            "created_at": l.created_at.isoformat(),
        }
        for l in logs
    ]


@router.get("/users")
def list_users(db: Session = Depends(get_db), _: User = Depends(require_roles(UserRole.ADMIN))):
    users = db.query(User).all()
    return [
        {
            "id": u.id,
            "email": u.email,
            "full_name": u.full_name,
            "role": u.role.value,
            "is_verified": u.is_verified,
        }
        for u in users
    ]


@router.get("/shipments")
def list_shipments(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.LOGISTICS, UserRole.ADMIN)),
):
    query = db.query(Shipment)
    if current_user.role == UserRole.LOGISTICS:
        query = query.filter(
            (Shipment.logistics_provider_id == current_user.id) | (Shipment.logistics_provider_id.is_(None))
        )
    shipments = query.order_by(Shipment.sequence_order).all()
    return [
        {
            "id": s.id,
            "order_id": s.order_id,
            "pickup": s.pickup_location_name,
            "delivery": s.delivery_location_name,
            "status": s.status.value,
            "distance_km": s.distance_km,
            "route": json.loads(s.route_json) if s.route_json else [],
        }
        for s in shipments
    ]


@router.get("/ml")
def ml_dashboard(db: Session = Depends(get_db), _: User = Depends(require_roles(UserRole.ADMIN))):
    """Model registry + prediction stats. Only measured metrics are shown."""
    from app.ai.model_registry import admin_ml_stats

    stats = admin_ml_stats(db)
    stats["disclaimer"] = (
        "Metrics were measured on synthetic demo data via backtests/simulations "
        "(see dataset_version). No claim is made about real-market accuracy."
    )
    return stats
