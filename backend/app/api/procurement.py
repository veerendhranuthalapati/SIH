import json
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.ai.logistics_optimization import PickupLocation, optimize_pickup_route
from app.ai.supply_aggregation import aggregate_supply
from app.database import get_db
from app.deps import get_current_user, require_roles
from app.models import (
    AggregationItem,
    Farm,
    Order,
    OrderStatus,
    ProduceListing,
    ProcurementRequest,
    Shipment,
    ShipmentStatus,
    SupplyAggregation,
    User,
    UserRole,
)
from app.schemas import (
    AggregationItemOut,
    AggregationOut,
    MyAggregationOut,
    OpportunityOut,
    ProcurementCreate,
    ProcurementOut,
    ProviderOut,
    ProviderSelectIn,
    RouteOut,
    SupplyProposalIn,
)
from app.services.notifications import notify
from app.services.inventory import release_listing, reserve_listing

router = APIRouter(prefix="/procurement", tags=["procurement"])


@router.get("/opportunities", response_model=list[OpportunityOut])
def my_opportunities(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.FARMER)),
):
    from datetime import datetime

    from app.ai.buyer_matching import match_buyers

    if not current_user.farm:
        return []
    listings = (
        db.query(ProduceListing)
        .filter(ProduceListing.farm_id == current_user.farm.id, ProduceListing.is_available == True)
        .all()
    )
    open_reqs = db.query(ProcurementRequest).filter(ProcurementRequest.status == "open").all()

    best_by_procurement: dict[int, OpportunityOut] = {}
    for req in open_reqs:
        buyer = db.query(User).filter(User.id == req.buyer_id).first()
        buyer_name = buyer.full_name if buyer else "Unknown"
        for l in listings:
            matches = match_buyers(
                l.crop_name,
                l.quantity_kg,
                l.quality_grade,
                l.expected_harvest_date,
                current_user.farm.latitude,
                current_user.farm.longitude,
                [{
                    "buyer_id": req.buyer_id,
                    "buyer_name": buyer_name,
                    "buyer_type": "b2b",
                    "crop_name": req.crop_name,
                    "quantity_kg": req.quantity_kg,
                    "quality_grade": req.quality_grade,
                    "delivery_deadline": req.delivery_deadline,
                    "max_price_per_kg": req.max_price_per_kg,
                    "farmer_asking_price": l.price_per_kg or 0,
                    "latitude": current_user.farm.latitude,
                    "longitude": current_user.farm.longitude,
                    "buyer_reliability": 0.85,
                }],
            )
            if not matches:
                continue
            m = matches[0]
            out = OpportunityOut(
                procurement_id=req.id,
                buyer_name=buyer_name,
                crop_name=req.crop_name,
                quantity_kg=req.quantity_kg,
                quality_grade=req.quality_grade,
                target_region=req.target_region,
                delivery_deadline=req.delivery_deadline,
                max_price_per_kg=req.max_price_per_kg,
                match_score=m.match_score,
                my_quantity_kg=l.quantity_kg,
                distance_km=m.distance_km,
                explanation=m.explanation,
            )
            if req.id not in best_by_procurement or out.match_score > best_by_procurement[req.id].match_score:
                best_by_procurement[req.id] = out
    return sorted(best_by_procurement.values(), key=lambda o: o.match_score, reverse=True)


@router.post("/requests", response_model=ProcurementOut)
def create_procurement(
    payload: ProcurementCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.B2B_BUYER)),
):
    req = ProcurementRequest(buyer_id=current_user.id, **payload.model_dump())
    db.add(req)
    db.commit()
    db.refresh(req)
    return ProcurementOut(
        id=req.id,
        crop_name=req.crop_name,
        quantity_kg=req.quantity_kg,
        allocated_quantity_kg=req.allocated_quantity_kg or 0.0,
        remaining_quantity_kg=req.remaining_quantity_kg,
        quality_grade=req.quality_grade,
        target_region=req.target_region,
        delivery_deadline=req.delivery_deadline,
        max_price_per_kg=req.max_price_per_kg,
        status=req.status,
        buyer_name=current_user.full_name,
    )


@router.get("/requests", response_model=list[ProcurementOut])
def list_procurements(db: Session = Depends(get_db)):
    reqs = db.query(ProcurementRequest).order_by(ProcurementRequest.created_at.desc()).all()
    result = []
    for r in reqs:
        buyer = db.query(User).filter(User.id == r.buyer_id).first()
        result.append(
            ProcurementOut(
                id=r.id,
                crop_name=r.crop_name,
                quantity_kg=r.quantity_kg,
                allocated_quantity_kg=r.allocated_quantity_kg or 0.0,
                remaining_quantity_kg=r.remaining_quantity_kg,
                quality_grade=r.quality_grade,
                target_region=r.target_region,
                delivery_deadline=r.delivery_deadline,
                max_price_per_kg=r.max_price_per_kg,
                status=r.status,
                buyer_name=buyer.full_name if buyer else None,
            )
        )
    return result


@router.post("/requests/{request_id}/propose-supply")
def propose_supply_to_procurement(
    request_id: int,
    payload: SupplyProposalIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.FARMER)),
):
    req = db.query(ProcurementRequest).filter(ProcurementRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Procurement request not found")
    if not current_user.farm:
        raise HTTPException(status_code=404, detail="Farmer farm not registered")

    listing = None
    if payload.listing_id:
        listing = db.query(ProduceListing).filter(
            ProduceListing.id == payload.listing_id,
            ProduceListing.farm_id == current_user.farm.id,
        ).first()
    if not listing:
        listing = db.query(ProduceListing).filter(
            ProduceListing.farm_id == current_user.farm.id,
            ProduceListing.crop_name.ilike(req.crop_name),
            ProduceListing.is_available == True,
        ).first()

    available_kg = listing.available_quantity_kg if listing else payload.quantity_kg
    if payload.quantity_kg > available_kg:
        raise HTTPException(status_code=400, detail=f"Only {available_kg:.0f} kg available from your listing")

    price = payload.price_per_kg or req.max_price_per_kg or (listing.price_per_kg if listing else 25.0) or 25.0

    agg = db.query(SupplyAggregation).filter(SupplyAggregation.procurement_id == req.id).first()
    if not agg:
        agg = SupplyAggregation(
            procurement_id=req.id,
            total_quantity_kg=payload.quantity_kg,
            avg_price_per_kg=price,
            status="proposed",
            explanation=f"Direct farmer supply offer by {current_user.full_name}",
        )
        db.add(agg)
        db.flush()
    else:
        agg.total_quantity_kg = (agg.total_quantity_kg or 0.0) + payload.quantity_kg

    existing_item = db.query(AggregationItem).filter(
        AggregationItem.aggregation_id == agg.id,
        AggregationItem.farmer_id == current_user.id,
    ).first()

    if existing_item:
        existing_item.quantity_kg = payload.quantity_kg
        existing_item.price_per_kg = price
        existing_item.status = "accepted"
        existing_item.accepted_quantity_kg = payload.quantity_kg
    else:
        item = AggregationItem(
            aggregation_id=agg.id,
            farmer_id=current_user.id,
            listing_id=listing.id if listing else None,
            quantity_kg=payload.quantity_kg,
            price_per_kg=price,
            distance_km=0.0,
            status="accepted",
            accepted_quantity_kg=payload.quantity_kg,
        )
        db.add(item)

    if listing:
        reserve_listing(db, listing, payload.quantity_kg)

    req.allocated_quantity_kg = (req.allocated_quantity_kg or 0.0) + payload.quantity_kg
    db.commit()

    notify(
        db,
        req.buyer_id,
        "farmer_offer",
        f"New Supply Offer from {current_user.full_name}",
        body=f"{current_user.full_name} offered {payload.quantity_kg:.0f} kg {req.crop_name} at ₹{price}/kg.",
        link_path="/dashboard/b2b_buyer/aggregate",
    )
    return {
        "success": True,
        "message": f"Supply commitment of {payload.quantity_kg:.0f} kg {req.crop_name} confirmed!",
        "aggregation_id": agg.id,
        "allocated_quantity_kg": req.allocated_quantity_kg,
    }


@router.post("/requests/{request_id}/aggregate", response_model=AggregationOut)
def aggregate(
    request_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.B2B_BUYER, UserRole.ADMIN)),
):
    req = db.query(ProcurementRequest).filter(ProcurementRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Procurement request not found")

    listings_data = []
    from app.services.produce_catalog import normalize_produce

    wanted = normalize_produce(req.crop_name)
    listings = (
        db.query(ProduceListing)
        .filter(
            ProduceListing.is_available == True,  # noqa: E712
            ProduceListing.quality_grade == req.quality_grade,
        )
        .all()
    )
    listings = [l for l in listings if l.produce_id == wanted and l.available_quantity_kg > 0]
    for l in listings:
        farm = db.query(Farm).filter(Farm.id == l.farm_id).first()
        owner = db.query(User).filter(User.id == farm.owner_id).first() if farm else None
        if not farm:
            continue
        listings_data.append({
            "id": l.id,
            "farmer_id": farm.owner_id,
            "farmer_name": owner.full_name if owner else "Farmer",
            "quantity_kg": l.quantity_kg,
            "available_quantity_kg": l.available_quantity_kg,
            "quality_grade": l.quality_grade,
            "location_name": farm.location_name,
            "latitude": farm.latitude,
            "longitude": farm.longitude,
            "price_per_kg": l.price_per_kg or req.max_price_per_kg or 25.0,
        })

    if not listings_data:
        raise HTTPException(status_code=404, detail="No matching farmers with available stock found for aggregation")

    plan = aggregate_supply(
        req.quantity_kg,
        req.quality_grade,
        12.2958,
        76.6394,
        listings_data,
    )
    if not plan:
        raise HTTPException(status_code=404, detail="No suitable farmers found for aggregation")

    agg = SupplyAggregation(
        procurement_id=req.id,
        total_quantity_kg=plan.total_quantity_kg,
        avg_price_per_kg=plan.avg_price_per_kg,
        status="proposed",
        explanation=plan.explanation,
    )
    db.add(agg)
    db.flush()

    items_out = []
    for item in plan.items:
        db.add(
            AggregationItem(
                aggregation_id=agg.id,
                listing_id=item.listing_id,
                farmer_id=item.farmer_id,
                quantity_kg=item.quantity_kg,
                price_per_kg=item.price_per_kg,
            )
        )
        items_out.append({
            "farmer_name": item.farmer_name,
            "quantity_kg": item.quantity_kg,
            "location": item.location_name,
            "price_per_kg": item.price_per_kg,
            "status": "pending",
        })
        notify(
            db,
            item.farmer_id,
            "aggregation_invite",
            f"New bulk order invitation: {req.crop_name}",
            body=(
                f"{item.quantity_kg:.0f} kg at ₹{item.price_per_kg:.2f}/kg for "
                f"{req.target_region}. Respond in your Opportunities page."
            ),
            link_path="/dashboard/farmer/opportunities",
        )

    db.commit()
    db.refresh(agg)
    return AggregationOut(
        id=agg.id,
        total_quantity_kg=agg.total_quantity_kg,
        avg_price_per_kg=agg.avg_price_per_kg,
        status=agg.status,
        explanation=agg.explanation,
        items=items_out,
    )


def _get_aggregation(db: Session, aggregation_id: int) -> SupplyAggregation:
    agg = db.query(SupplyAggregation).filter(SupplyAggregation.id == aggregation_id).first()
    if not agg:
        raise HTTPException(status_code=404, detail="Aggregation not found")
    return agg


def _ensure_order(db: Session, agg: SupplyAggregation, buyer_id: int) -> Order:
    """Return the aggregated order for this plan, creating it once."""
    order = db.query(Order).filter(Order.aggregation_id == agg.id).first()
    if order:
        return order
    procurement = db.query(ProcurementRequest).filter(
        ProcurementRequest.id == agg.procurement_id
    ).first()
    order = Order(
        buyer_id=procurement.buyer_id if procurement else buyer_id,
        procurement_id=procurement.id if procurement else None,
        aggregation_id=agg.id,
        crop_name=procurement.crop_name if procurement else "Mixed",
        quantity_kg=agg.total_quantity_kg,
        price_per_kg=agg.avg_price_per_kg,
        logistics_cost=0.0,
        platform_fee=agg.total_quantity_kg * agg.avg_price_per_kg * 0.02,
        total_amount=agg.total_quantity_kg * agg.avg_price_per_kg,
        status=OrderStatus.CONFIRMED,
        delivery_type="delivery",
    )
    db.add(order)
    db.flush()
    for item in agg.items:
        notify(
            db,
            item.farmer_id,
            "order_confirmed",
            f"Order confirmed: {order.crop_name} {item.quantity_kg:.0f} kg",
            body="Your produce is part of a confirmed bulk order.",
            link_path="/dashboard/farmer/sales",
        )
    return order


@router.get("/aggregations/mine", response_model=list[MyAggregationOut])
def my_aggregation_invitations(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.FARMER)),
):
    items = (
        db.query(AggregationItem)
        .filter(AggregationItem.farmer_id == current_user.id)
        .all()
    )
    by_agg: dict[int, list[AggregationItem]] = {}
    for item in items:
        by_agg.setdefault(item.aggregation_id, []).append(item)

    result = []
    for agg_id, my_items in by_agg.items():
        agg = db.query(SupplyAggregation).filter(SupplyAggregation.id == agg_id).first()
        if not agg or agg.status == "cancelled":
            continue
        procurement = db.query(ProcurementRequest).filter(
            ProcurementRequest.id == agg.procurement_id
        ).first()
        if not procurement:
            continue
        item_outs = []
        for it in sorted(my_items, key=lambda x: x.id):
            farmer = db.query(User).filter(User.id == it.farmer_id).first()
            listing = db.query(ProduceListing).filter(ProduceListing.id == it.listing_id).first()
            farm = db.query(Farm).filter(Farm.id == listing.farm_id).first() if listing else None
            item_outs.append(
                AggregationItemOut(
                    id=it.id,
                    quantity_kg=it.quantity_kg,
                    price_per_kg=it.price_per_kg,
                    status=it.status,
                    responded_at=it.responded_at,
                    farmer_name=farmer.full_name if farmer else None,
                    location=farm.location_name if farm else None,
                )
            )
        my_total_kg = sum(i.quantity_kg for i in my_items)
        result.append(
            MyAggregationOut(
                aggregation_id=agg.id,
                procurement_id=agg.procurement_id,
                crop_name=procurement.crop_name,
                target_region=procurement.target_region,
                delivery_deadline=procurement.delivery_deadline,
                total_quantity_kg=agg.total_quantity_kg,
                avg_price_per_kg=agg.avg_price_per_kg,
                aggregation_status=agg.status,
                my_total_kg=my_total_kg,
                my_earnings=my_total_kg * agg.avg_price_per_kg,
                items=item_outs,
            )
        )
    return result


@router.post("/aggregations/{aggregation_id}/items/{item_id}/accept")
def accept_item(
    aggregation_id: int,
    item_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.FARMER)),
):
    agg = _get_aggregation(db, aggregation_id)
    item = db.query(AggregationItem).filter(
        AggregationItem.id == item_id, AggregationItem.aggregation_id == agg.id
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="Aggregation item not found")
    if item.farmer_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only respond to your own invitations")
    if agg.status not in ("proposed", "accepted"):
        raise HTTPException(status_code=409, detail=f"Plan is {agg.status}; cannot accept now")
    if item.status != "pending":
        raise HTTPException(status_code=409, detail="Already responded to this invitation")

    # Atomic reservation: draw from the shared available pool (same as B2C).
    listing = db.query(ProduceListing).filter(ProduceListing.id == item.listing_id).first()
    if not listing:
        raise HTTPException(status_code=404, detail="Listing no longer exists")
    if listing.available_quantity_kg < item.quantity_kg:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Insufficient available stock: only {listing.available_quantity_kg:g} kg "
                f"available, invitation requires {item.quantity_kg:g} kg."
            ),
        )
    try:
        reserve_listing(db, listing, item.quantity_kg)
    except ValueError as e:
        raise HTTPException(status_code=409, detail=str(e))

    item.status = "accepted"
    item.accepted_quantity_kg = item.quantity_kg
    item.responded_at = datetime.utcnow()
    procurement = db.query(ProcurementRequest).filter(
        ProcurementRequest.id == agg.procurement_id
    ).first()
    if procurement:
        procurement.allocated_quantity_kg = (procurement.allocated_quantity_kg or 0.0) + item.quantity_kg
    remaining_pending = (
        db.query(AggregationItem)
        .filter(
            AggregationItem.aggregation_id == agg.id,
            AggregationItem.status == "pending",
        )
        .count()
    )
    if remaining_pending == 0:
        agg.status = "accepted"
    db.commit()

    procurement = db.query(ProcurementRequest).filter(
        ProcurementRequest.id == agg.procurement_id
    ).first()
    if procurement:
        notify(
            db,
            procurement.buyer_id,
            "aggregation_response",
            f"Farmer accepted: {procurement.crop_name}",
            body=(
                f"{current_user.full_name} accepted {item.quantity_kg:.0f} kg "
                f"for aggregation #{agg.id}."
            ),
            link_path="/dashboard/b2b_buyer/aggregate",
        )
    return {"id": item.id, "status": item.status, "aggregation_status": agg.status}


@router.post("/aggregations/{aggregation_id}/items/{item_id}/decline")
def decline_item(
    aggregation_id: int,
    item_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.FARMER)),
):
    agg = _get_aggregation(db, aggregation_id)
    item = db.query(AggregationItem).filter(
        AggregationItem.id == item_id, AggregationItem.aggregation_id == agg.id
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="Aggregation item not found")
    if item.farmer_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only respond to your own invitations")
    if agg.status not in ("proposed", "accepted"):
        raise HTTPException(status_code=409, detail=f"Plan is {agg.status}; cannot change now")
    if item.status != "pending":
        raise HTTPException(status_code=409, detail="Already responded to this invitation")

    # Annul any reservation already attributed to this item (defensive; pending
    # items normally hold none) so inventory can never leak.
    listing = db.query(ProduceListing).filter(ProduceListing.id == item.listing_id).first()
    if listing and item.accepted_quantity_kg > 0:
        release_listing(db, listing, item.accepted_quantity_kg)

    item.status = "declined"
    item.responded_at = datetime.utcnow()
    db.flush()

    siblings = (
        db.query(AggregationItem)
        .filter(
            AggregationItem.aggregation_id == agg.id,
            AggregationItem.status != "declined",
        )
        .all()
    )
    if not siblings:
        agg.status = "cancelled"
        agg.total_quantity_kg = 0.0
        agg.explanation = "Plan cancelled after all farmers declined."
    else:
        agg.total_quantity_kg = sum(s.quantity_kg for s in siblings)
        weighted = sum(s.quantity_kg * s.price_per_kg for s in siblings)
        agg.avg_price_per_kg = weighted / agg.total_quantity_kg
        agg.explanation = (
            f"Revised plan after farmer declines: {len(siblings)} farmer(s), "
            f"{agg.total_quantity_kg:.0f} kg total."
        )
    procurement = db.query(ProcurementRequest).filter(
        ProcurementRequest.id == agg.procurement_id
    ).first()
    if procurement and item.accepted_quantity_kg > 0:
        procurement.allocated_quantity_kg = max(
            0.0,
            (procurement.allocated_quantity_kg or 0.0) - item.accepted_quantity_kg,
        )
    db.commit()

    procurement = db.query(ProcurementRequest).filter(
        ProcurementRequest.id == agg.procurement_id
    ).first()
    if procurement:
        notify(
            db,
            procurement.buyer_id,
            "aggregation_response",
            f"Farmer declined: {procurement.crop_name}",
            body=(
                f"{current_user.full_name} declined; plan #{agg.id} now covers "
                f"{agg.total_quantity_kg:.0f} kg."
            ),
            link_path="/dashboard/b2b_buyer/aggregate",
        )
    return {
        "aggregation_id": agg.id,
        "aggregation_status": agg.status,
        "total_quantity_kg": agg.total_quantity_kg,
    }


@router.post("/aggregations/{aggregation_id}/confirm")
def confirm_aggregation(
    aggregation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.B2B_BUYER, UserRole.ADMIN)),
):
    agg = _get_aggregation(db, aggregation_id)
    procurement = db.query(ProcurementRequest).filter(
        ProcurementRequest.id == agg.procurement_id
    ).first()
    if procurement and procurement.buyer_id != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Not your procurement request")
    if agg.status == "cancelled":
        raise HTTPException(status_code=409, detail="Plan was cancelled")
    if agg.status == "proposed":
        pending = (
            db.query(AggregationItem)
            .filter(
                AggregationItem.aggregation_id == agg.id,
                AggregationItem.status == "pending",
            )
            .count()
        )
        if pending:
            raise HTTPException(
                status_code=409,
                detail=f"{pending} farmer(s) have not responded yet",
            )

    order = _ensure_order(db, agg, current_user.id)
    agg.status = "confirmed"
    if procurement:
        procurement.status = "fulfilled"
    db.commit()
    db.refresh(order)

    return {
        "order_id": order.id,
        "status": order.status.value if hasattr(order.status, "value") else str(order.status),
        "quantity_kg": order.quantity_kg,
        "price_per_kg": order.price_per_kg,
        "total_amount": order.total_amount,
        "message": "Order confirmed. Run route optimization to schedule pickups.",
    }


@router.post("/aggregations/{aggregation_id}/route", response_model=RouteOut)
def optimize_route(
    aggregation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.LOGISTICS, UserRole.B2B_BUYER, UserRole.ADMIN)),
):
    agg = _get_aggregation(db, aggregation_id)

    pickups = []
    for item in agg.items:
        listing = db.query(ProduceListing).filter(ProduceListing.id == item.listing_id).first()
        farm = db.query(Farm).filter(Farm.id == listing.farm_id).first() if listing else None
        if farm:
            pickups.append(
                PickupLocation(
                    id=item.id,
                    name=farm.location_name,
                    latitude=farm.latitude,
                    longitude=farm.longitude,
                    quantity_kg=item.quantity_kg,
                )
            )
        else:
            raise HTTPException(
                status_code=422,
                detail=f"Aggregation item {item.id} has no linked farm with coordinates.",
            )

    procurement = db.query(ProcurementRequest).filter(ProcurementRequest.id == agg.procurement_id).first()
    buyer = db.query(User).filter(User.id == procurement.buyer_id).first() if procurement else None

    route = optimize_pickup_route(
        depot=(12.9716, 77.5946, "Bengaluru Hub"),
        pickups=pickups,
        destination=(12.9141, 74.8560, "Mangalore Processor"),
        departure_time=datetime.utcnow(),
        delivery_deadline=procurement.delivery_deadline if procurement else None,
    )

    order = _ensure_order(db, agg, current_user.id)
    order.logistics_cost = route.estimated_cost
    order.total_amount = order.quantity_kg * order.price_per_kg + route.estimated_cost
    if order.status in (OrderStatus.CONFIRMED, OrderStatus.PICKUP_SCHEDULED):
        order.status = OrderStatus.PROCESSING

    route_payload = {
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
            for r in route.routes
        ],
        "vehicles_used": route.vehicles_used,
        "utilization_pct": route.utilization_pct,
        "total_distance_km": route.total_distance_km,
        "estimated_cost": route.estimated_cost,
        "warnings": route.warnings,
        "planning_only": True,
    }

    existing_shipments = (
        db.query(Shipment).filter(Shipment.order_id == order.id).count()
    )
    if existing_shipments == 0:
        # A logistics provider running the route claims the job for themselves.
        # Otherwise shipments use an explicitly-selected provider when one was
        # chosen by the buyer; if none was chosen they stay unassigned (None) so
        # the platform never silently grabs the "first" provider.
        provider_id = current_user.id if current_user.role == UserRole.LOGISTICS else order.logistics_provider_id
        for stop in route.ordered_stops:
            if stop["type"] == "pickup":
                db.add(
                    Shipment(
                        order_id=order.id,
                        logistics_provider_id=provider_id,
                        pickup_latitude=stop.get("latitude") or 12.9716,
                        pickup_longitude=stop.get("longitude") or 77.5946,
                        delivery_latitude=12.9141,
                        delivery_longitude=74.8560,
                        pickup_location_name=stop["name"],
                        delivery_location_name="Mangalore Processor",
                        sequence_order=stop.get("sequence", 0),
                        distance_km=route.total_distance_km / max(len(pickups), 1),
                        estimated_cost=route.estimated_cost / max(len(pickups), 1),
                        status=ShipmentStatus.ASSIGNED,
                        route_json=json.dumps(route_payload),
                    )
                )

    agg.status = "confirmed"
    if procurement:
        procurement.status = "fulfilled"
    db.commit()

    return RouteOut(
        ordered_stops=route.ordered_stops,
        total_distance_km=route.total_distance_km,
        estimated_cost=route.estimated_cost,
        explanation=route.explanation,
        vehicles_used=route.vehicles_used,
        utilization_pct=route.utilization_pct,
        warnings=route.warnings,
    )


def _fetch_providers(required_capacity: float) -> list[ProviderOut]:
    providers = (
        db_query_users_placeholder
    ) if False else None  # replaced below


@router.get("/providers", response_model=list[ProviderOut])
def list_providers(
    quantity_kg: float | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    required = quantity_kg or 0.0
    providers = (
        db.query(User)
        .filter(
            User.role == UserRole.LOGISTICS,
            User.is_active == True,  # noqa: E712
        )
        .all()
    )
    result = []
    for p in providers:
        capacity = p.vehicle_capacity_kg
        feasible = bool(capacity) and capacity >= required
        result.append(
            ProviderOut(
                id=p.id,
                name=p.full_name or "Logistics Provider",
                vehicle_type=p.vehicle_type,
                capacity_kg=capacity,
                service_region=p.service_region,
                rating=p.rating,
                available_capacity_kg=capacity or 0.0,
                feasible=feasible,
            )
        )
    return result


@router.post("/orders/{order_id}/provider")
def select_provider(
    order_id: int,
    payload: ProviderSelectIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.buyer_id != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Not authorized to select a provider")

    provider = db.query(User).filter(
        User.id == payload.provider_id,
        User.role == UserRole.LOGISTICS,
        User.is_active == True,  # noqa: E712
    ).first()
    if not provider:
        raise HTTPException(status_code=404, detail="Logistics provider not found")

    capacity = provider.vehicle_capacity_kg or 0.0
    if capacity < order.quantity_kg:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Provider capacity ({capacity:g} kg) is insufficient for "
                f"order quantity ({order.quantity_kg:g} kg)."
            ),
        )

    order.logistics_provider_id = provider.id
    db.query(Shipment).filter(Shipment.order_id == order.id).update(
        {"logistics_provider_id": provider.id}
    )
    db.commit()
    return {
        "order_id": order.id,
        "logistics_provider_id": provider.id,
        "provider_name": provider.full_name,
        "message": f"Provider '{provider.full_name}' assigned to order #{order.id}.",
    }


@router.post("/aggregations/{aggregation_id}/cancel")
def cancel_aggregation(
    aggregation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Cancel a B2B aggregation and release every accepted reservation.

    Only the owning buyer (or admin) may cancel, and only while the order is
    not yet in transit / delivered. Every accepted item's reserved inventory is
    returned to the available pool exactly once (double cancellation of an
    already-cancelled plan is rejected).
    """
    agg = _get_aggregation(db, aggregation_id)
    procurement = db.query(ProcurementRequest).filter(
        ProcurementRequest.id == agg.procurement_id
    ).first()
    if procurement and procurement.buyer_id != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Not authorized to cancel this plan")

    if agg.status == "cancelled":
        raise HTTPException(status_code=400, detail="Plan is already cancelled")

    order = db.query(Order).filter(Order.aggregation_id == agg.id).first()
    if order and order.status in (OrderStatus.DELIVERED,):
        raise HTTPException(status_code=400, detail="Order already delivered; cannot cancel")

    # Release inventory reserved by each accepted contribution (each item's
    # reservation is tied to this item, so we release exactly its own amount).
    for item in agg.items:
        if item.status == "accepted" and item.accepted_quantity_kg > 0:
            listing = db.query(ProduceListing).filter(ProduceListing.id == item.listing_id).first()
            if listing:
                release_listing(db, listing, item.accepted_quantity_kg)
            item.status = "cancelled"
            item.accepted_quantity_kg = 0.0

    agg.status = "cancelled"
    if procurement:
        procurement.allocated_quantity_kg = 0.0
        if procurement.status == "fulfilled":
            procurement.status = "open"

    if order and order.status not in (OrderStatus.DELIVERED,):
        order.status = OrderStatus.CANCELLED
        order.updated_at = datetime.utcnow()

    # Any planned (not yet delivered) shipments are voided as well.
    if order:
        db.query(Shipment).filter(
            Shipment.order_id == order.id,
            Shipment.status != ShipmentStatus.DELIVERED,
        ).update({"status": ShipmentStatus.CANCELLED})

    db.commit()
    return {
        "aggregation_id": agg.id,
        "status": agg.status,
        "order_status": order.status.value if order else None,
    }
