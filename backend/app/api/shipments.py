import json

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_roles
from app.models import (
    ORDER_STATUS_FLOW,
    Order,
    OrderStatus,
    Shipment,
    ShipmentStatus,
    User,
    UserRole,
)
from app.services.notifications import notify

router = APIRouter(prefix="/shipments", tags=["shipments"])

SHIPMENT_FLOW: dict[ShipmentStatus, set[ShipmentStatus]] = {
    ShipmentStatus.ASSIGNED: {ShipmentStatus.PICKED_UP},
    ShipmentStatus.PICKED_UP: {ShipmentStatus.IN_TRANSIT},
    ShipmentStatus.IN_TRANSIT: {ShipmentStatus.DELIVERED},
    ShipmentStatus.DELIVERED: set(),
}

_ORDER_CASCADE = {
    ShipmentStatus.PICKED_UP: OrderStatus.PICKUP,
    ShipmentStatus.IN_TRANSIT: OrderStatus.IN_TRANSIT,
    ShipmentStatus.DELIVERED: OrderStatus.DELIVERED,
}


def _shipment_out(s: Shipment) -> dict:
    route = None
    if s.route_json:
        try:
            route = json.loads(s.route_json)
        except (TypeError, ValueError):
            route = None
    return {
        "id": s.id,
        "order_id": s.order_id,
        "pickup_location_name": s.pickup_location_name,
        "delivery_location_name": s.delivery_location_name,
        "sequence_order": s.sequence_order,
        "distance_km": s.distance_km,
        "estimated_cost": s.estimated_cost,
        "status": s.status.value if hasattr(s.status, "value") else str(s.status),
        "logistics_provider_id": s.logistics_provider_id,
        "route": route,
    }


@router.get("/mine")
def my_shipments(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.LOGISTICS, UserRole.ADMIN)),
):
    query = db.query(Shipment).order_by(Shipment.order_id, Shipment.sequence_order)
    if current_user.role == UserRole.LOGISTICS:
        query = query.filter(Shipment.logistics_provider_id == current_user.id)
    return [_shipment_out(s) for s in query.all()]


@router.patch("/{shipment_id}/status")
def update_shipment_status(
    shipment_id: int,
    new_status: ShipmentStatus,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.LOGISTICS, UserRole.ADMIN)),
):
    shipment = db.query(Shipment).filter(Shipment.id == shipment_id).first()
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")
    if (
        current_user.role == UserRole.LOGISTICS
        and shipment.logistics_provider_id != current_user.id
    ):
        raise HTTPException(status_code=403, detail="Not your shipment")

    allowed = SHIPMENT_FLOW.get(shipment.status, set())
    if new_status not in allowed:
        raise HTTPException(
            status_code=409,
            detail=f"Cannot move shipment from {shipment.status.value} to {new_status.value}",
        )

    shipment.status = new_status
    order = db.query(Order).filter(Order.id == shipment.order_id).first()
    order_status = None
    if order:
        target = _ORDER_CASCADE[new_status]
        allowed = ORDER_STATUS_FLOW.get(order.status, set())
        if target == OrderStatus.DELIVERED:
            siblings = (
                db.query(Shipment).filter(Shipment.order_id == order.id).all()
            )
            if all(s.status == ShipmentStatus.DELIVERED for s in siblings) and (
                OrderStatus.DELIVERED in allowed
            ):
                order.status = OrderStatus.DELIVERED
                order_status = order.status.value
                notify(
                    db,
                    order.buyer_id,
                    "order_delivered",
                    f"Order #{order.id} delivered",
                    body="All shipments for your order have been delivered.",
                    link_path="/dashboard/b2b_buyer",
                )
        else:
            if target in allowed:
                order.status = target
                order_status = target.value
                if target == OrderStatus.IN_TRANSIT:
                    notify(
                        db,
                        order.buyer_id,
                        "order_in_transit",
                        f"Order #{order.id} is on the way",
                        body="A shipment for your order has left the pickup point.",
                        link_path="/dashboard/b2b_buyer",
                    )
    db.commit()
    return {
        **_shipment_out(shipment),
        "order_status": order_status,
    }
