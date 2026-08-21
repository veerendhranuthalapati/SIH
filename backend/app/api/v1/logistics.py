from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.ai.logistics_optimization import PickupLocation, optimize_pickup_route
from app.database import get_db
from app.deps import get_current_user
from app.models import User


def _naive_utc(v: datetime) -> datetime:
    if v.tzinfo is not None:
        v = v.astimezone(timezone.utc).replace(tzinfo=None)
    return v


class PlanPickup(BaseModel):
    id: int = 0
    name: str
    latitude: float | None = None
    longitude: float | None = None
    quantity_kg: float = Field(gt=0)


class LogisticsPlanRequest(BaseModel):
    pickups: list[PlanPickup]
    vehicle_capacity_kg: float = Field(default=5000, gt=0)
    depot_latitude: float = 12.9716
    depot_longitude: float = 77.5946
    depot_name: str = "Bengaluru Hub"
    destination_latitude: float = 12.9141
    destination_longitude: float = 74.8560
    destination_name: str = "Mangalore Processor"
    departure_time: datetime | None = None
    delivery_deadline: datetime | None = None

    @field_validator("departure_time", "delivery_deadline")
    @classmethod
    def _naive(cls, v):
        return _naive_utc(v) if v is not None else None


router = APIRouter(prefix="/v1/logistics", tags=["logistics-v1"])


@router.post("/plan")
def plan_route(payload: LogisticsPlanRequest, current_user: User = Depends(get_current_user)):
    pickups = [
        PickupLocation(
            id=p.id, name=p.name, latitude=p.latitude,
            longitude=p.longitude, quantity_kg=p.quantity_kg,
        )
        for p in payload.pickups
    ]
    try:
        plan = optimize_pickup_route(
            depot=(payload.depot_latitude, payload.depot_longitude, payload.depot_name),
            pickups=pickups,
            destination=(
                payload.destination_latitude,
                payload.destination_longitude,
                payload.destination_name,
            ),
            vehicle_capacity_kg=payload.vehicle_capacity_kg,
            departure_time=payload.departure_time,
            delivery_deadline=payload.delivery_deadline,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    return {
        "routes": [
            {
                "vehicle_id": r.vehicle_id,
                "ordered_stops": r.ordered_stops,
                "load_kg": r.load_kg,
                "capacity_kg": r.capacity_kg,
                "distance_km": r.distance_km,
                "cost": r.cost,
                "utilization_pct": r.utilization_pct,
                "estimated_duration_hours": r.estimated_duration_hours,
                "estimated_delivery_time": r.estimated_delivery_time,
                "deadline_met": r.deadline_met,
            }
            for r in plan.routes
        ],
        "vehicles_used": plan.vehicles_used,
        "total_load_kg": plan.total_load_kg,
        "fleet_capacity_kg": plan.fleet_capacity_kg,
        "utilization_pct": plan.utilization_pct,
        "total_distance_km": plan.total_distance_km,
        "estimated_cost": plan.estimated_cost,
        "ordered_stops": plan.ordered_stops,
        "explanation": plan.explanation,
        "warnings": plan.warnings,
        "planning_only": True,
    }
