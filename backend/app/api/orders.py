from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.ai.buyer_matching import haversine_km
from app.config import settings
from app.database import get_db
from app.deps import get_current_user, require_roles
from app.models import ORDER_STATUS_FLOW, Farm, Order, OrderStatus, ProduceListing, Shipment, User, UserRole
from app.schemas import OrderCreate, OrderOut
from app.services.notifications import notify

router = APIRouter(prefix="/orders", tags=["orders"])


def _order_out(o: Order) -> OrderOut:
    return OrderOut(
        id=o.id,
        crop_name=o.crop_name,
        quantity_kg=o.quantity_kg,
        price_per_kg=o.price_per_kg,
        logistics_cost=o.logistics_cost,
        platform_fee=o.platform_fee,
        total_amount=o.total_amount,
        status=o.status.value,
        delivery_type=o.delivery_type,
        created_at=o.created_at,
    )


@router.post("/", response_model=OrderOut)
def create_order(
    payload: OrderCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.CONSUMER, UserRole.B2B_BUYER)),
):
    listing = db.query(ProduceListing).filter(ProduceListing.id == payload.listing_id).first()
    if not listing or not listing.is_available:
        raise HTTPException(status_code=404, detail="Listing not available")
    if payload.quantity_kg > listing.quantity_kg:
        raise HTTPException(status_code=400, detail="Insufficient quantity")

    farm = db.query(Farm).filter(Farm.id == listing.farm_id).first()
    price = listing.price_per_kg or 25.0
    subtotal = price * payload.quantity_kg

    dist = 50.0
    if farm:
        dist = haversine_km(farm.latitude, farm.longitude, 12.9716, 77.5946)
    logistics = round(dist * 0.15 * (payload.quantity_kg / 100), 2)
    platform = round(subtotal * settings.platform_fee_percent / 100, 2)
    total = round(subtotal + logistics + platform, 2)

    seller = db.query(User).filter(User.id == farm.owner_id).first() if farm else None

    order = Order(
        buyer_id=current_user.id,
        seller_id=seller.id if seller else None,
        listing_id=listing.id,
        crop_name=listing.crop_name,
        quantity_kg=payload.quantity_kg,
        price_per_kg=price,
        logistics_cost=logistics,
        platform_fee=platform,
        total_amount=total,
        status=OrderStatus.CONFIRMED,
        delivery_type=payload.delivery_type,
        destination_address=payload.destination_address,
    )
    db.add(order)
    listing.quantity_kg -= payload.quantity_kg
    if listing.quantity_kg <= 0:
        listing.is_available = False
    if seller:
        notify(
            db,
            seller.id,
            "order_placed",
            f"New order: {listing.crop_name} {payload.quantity_kg:.0f} kg",
            body=f"₹{total:.2f} total. Check your Sales page for details.",
            link_path="/dashboard/farmer/sales",
        )
    db.commit()
    db.refresh(order)
    return _order_out(order)


@router.get("/my", response_model=list[OrderOut])
def my_orders(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    orders = db.query(Order).filter(Order.buyer_id == current_user.id).order_by(Order.created_at.desc()).all()
    return [_order_out(o) for o in orders]


@router.get("/sales", response_model=list[OrderOut])
def my_sales(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.FARMER)),
):
    if not current_user.farm:
        return []
    listing_ids = [
        l.id
        for l in db.query(ProduceListing.id).filter(ProduceListing.farm_id == current_user.farm.id).all()
    ]
    orders = (
        db.query(Order)
        .filter(Order.listing_id.in_(listing_ids))
        .order_by(Order.created_at.desc())
        .all()
        if listing_ids
        else []
    )
    return [_order_out(o) for o in orders]


def _can_view(order: Order, user: User, db: Session) -> bool:
    if user.role == UserRole.ADMIN:
        return True
    if order.buyer_id == user.id:
        return True
    if order.seller_id == user.id:
        return True
    if user.role == UserRole.LOGISTICS:
        linked = db.query(Shipment).filter(
            Shipment.order_id == order.id, Shipment.logistics_provider_id == user.id
        ).first()
        if linked:
            return True
    return False


@router.get("/{order_id}", response_model=OrderOut)
def get_order(order_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if not _can_view(order, current_user, db):
        raise HTTPException(status_code=403, detail="Not authorized")
    return _order_out(order)


@router.patch("/{order_id}/status")
def update_status(
    order_id: int,
    status: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.LOGISTICS, UserRole.ADMIN)),
):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    try:
        new_status = OrderStatus(status)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid status")
    allowed = ORDER_STATUS_FLOW.get(order.status, set())
    if new_status not in allowed and new_status != order.status:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot move from '{order.status.value}' to '{new_status.value}'",
        )
    order.status = new_status
    order.updated_at = datetime.utcnow()
    label = new_status.value.replace("_", " ")
    if order.buyer_id and order.buyer_id != current_user.id:
        notify(
            db,
            order.buyer_id,
            "order_status",
            f"Order #{order.id} is now {label}",
            link_path="/dashboard/consumer/orders",
        )
    if order.seller_id and order.seller_id != current_user.id:
        notify(
            db,
            order.seller_id,
            "order_status",
            f"Order #{order.id} is now {label}",
            link_path="/dashboard/farmer/sales",
        )
    db.commit()
    return {"id": order.id, "status": order.status.value}
