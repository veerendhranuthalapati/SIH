from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.ai.buyer_matching import haversine_km
from app.config import settings
from app.database import get_db
from app.deps import get_current_user, require_roles
from app.models import (
    ORDER_STATUS_FLOW,
    Farm,
    Order,
    OrderStatus,
    ProduceListing,
    Shipment,
    User,
    UserRole,
)
from app.schemas import FarmerDispatchIn, OrderCreate, OrderOut
from app.services.inventory import release_listing, reserve_listing
from app.services.notifications import notify

router = APIRouter(prefix="/orders", tags=["orders"])

# Order stages from which a buyer/seller may cancel (before any shipment is in transit).
CANCELLABLE = {
    OrderStatus.PENDING,
    OrderStatus.CONFIRMED,
    OrderStatus.PROCESSING,
    OrderStatus.PICKUP,
    OrderStatus.PICKUP_SCHEDULED,
}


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
        procurement_id=o.procurement_id,
        logistics_provider_id=o.logistics_provider_id,
        created_at=o.created_at,
    )


@router.post("/", response_model=OrderOut)
def create_order(
    payload: OrderCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.CONSUMER, UserRole.B2B_BUYER)),
):
    listing = db.query(ProduceListing).filter(ProduceListing.id == payload.listing_id).first()
    if not listing:
        raise HTTPException(status_code=404, detail="Listing not found")
    if not listing.is_available:
        raise HTTPException(status_code=404, detail="Listing not available")
    if payload.quantity_kg <= 0:
        raise HTTPException(status_code=400, detail="Quantity must be positive")
    if payload.quantity_kg > listing.available_quantity_kg:
        raise HTTPException(
            status_code=409,
            detail=f"Only {listing.available_quantity_kg:g} kg available",
        )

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

    # Atomically move the requested kg from available -> reserved (row lock).
    reserve_listing(db, listing, payload.quantity_kg)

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
    db.flush()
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


@router.post("/farmer-dispatch", response_model=OrderOut)
def create_farmer_dispatch(
    payload: FarmerDispatchIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.FARMER)),
):
    if not current_user.farm:
        raise HTTPException(status_code=404, detail="Farm not found")
    listing = db.query(ProduceListing).filter(
        ProduceListing.id == payload.listing_id,
        ProduceListing.farm_id == current_user.farm.id,
    ).first()
    if not listing:
        raise HTTPException(status_code=404, detail="Listing not found")
    if payload.quantity_kg > listing.available_quantity_kg:
        raise HTTPException(status_code=400, detail=f"Only {listing.available_quantity_kg:.0f} kg available")

    subtotal = payload.price_per_kg * payload.quantity_kg
    logistics = round(payload.logistics_cost_per_kg * payload.quantity_kg, 2)
    platform = round(subtotal * settings.platform_fee_percent / 100, 2)
    total = round(subtotal - logistics - platform, 2)

    reserve_listing(db, listing, payload.quantity_kg)

    provider = db.query(User).filter(User.role == UserRole.LOGISTICS).first()

    order = Order(
        buyer_id=current_user.id,
        seller_id=current_user.id,
        listing_id=listing.id,
        crop_name=listing.crop_name,
        quantity_kg=payload.quantity_kg,
        price_per_kg=payload.price_per_kg,
        logistics_cost=logistics,
        platform_fee=platform,
        total_amount=total,
        status=OrderStatus.CONFIRMED,
        delivery_type="mandi_dispatch",
        destination_address=f"{payload.market_city} Mandi Yard",
        logistics_provider_id=provider.id if provider else None,
    )
    db.add(order)
    db.flush()

    shipment = Shipment(
        order_id=order.id,
        status=OrderStatus.CONFIRMED,
        logistics_provider_id=provider.id if provider else None,
        estimated_pickup=datetime.utcnow(),
    )
    db.add(shipment)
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


@router.post("/{order_id}/cancel", response_model=OrderOut)
def cancel_order(
    order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if not _can_view(order, current_user, db):
        raise HTTPException(status_code=403, detail="Not authorized")

    if order.status == OrderStatus.CANCELLED:
        raise HTTPException(status_code=400, detail="Order already cancelled")
    if order.status not in CANCELLABLE:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot cancel order in state '{order.status.value}'",
        )

    # Return any still-reserved inventory back to the available pool.
    if order.listing_id:
        listing = db.query(ProduceListing).filter(ProduceListing.id == order.listing_id).first()
        if listing:
            release_listing(db, listing, order.quantity_kg)

    order.status = OrderStatus.CANCELLED
    order.updated_at = datetime.utcnow()
    for uid, path in ((order.buyer_id, "/dashboard/consumer/orders"), (order.seller_id, "/dashboard/farmer/sales")):
        if uid:
            notify(db, uid, "order_cancelled", f"Order #{order.id} was cancelled", link_path=path)
    db.commit()
    db.refresh(order)
    return _order_out(order)
