from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user, require_roles
from app.models import Farm, ProduceListing, User, UserRole
from app.schemas import (
    FarmCreate,
    FarmOut,
    FarmerProfileOut,
    ListingCreate,
    ListingDetailOut,
    ListingOut,
    ListingUpdate,
)

router = APIRouter(prefix="/farmers", tags=["farmers"])


def _listing_out(db: Session, l: ProduceListing) -> ListingOut:
    from app.schemas import ListingOut as LO

    farm = db.query(Farm).filter(Farm.id == l.farm_id).first()
    owner = db.query(User).filter(User.id == farm.owner_id).first() if farm else None
    return LO(
        **{c.name: getattr(l, c.name) for c in l.__table__.columns},
        available_quantity_kg=l.available_quantity_kg,
        farmer_name=owner.full_name if owner else None,
        location_name=farm.location_name if farm else None,
    )


@router.post("/farm", response_model=FarmOut)
def create_farm(
    payload: FarmCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.FARMER)),
):
    if current_user.farm:
        raise HTTPException(status_code=400, detail="Farm profile already exists")
    farm = Farm(owner_id=current_user.id, **payload.model_dump())
    db.add(farm)
    db.commit()
    db.refresh(farm)
    return farm


@router.get("/farm", response_model=FarmOut)
def get_farm(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.FARMER)),
):
    if not current_user.farm:
        raise HTTPException(status_code=404, detail="Farm not found")
    return current_user.farm


@router.post("/listings", response_model=ListingOut)
def create_listing(
    payload: ListingCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.FARMER)),
):
    if not current_user.farm:
        raise HTTPException(status_code=400, detail="Create farm profile first")
    from app.services.produce_catalog import normalize_produce

    listing = ProduceListing(
        farm_id=current_user.farm.id,
        crop_name=payload.crop_name,
        produce_id=normalize_produce(payload.crop_name),
        quantity_kg=payload.quantity_kg,
        quality_grade=payload.quality_grade,
        expected_harvest_date=payload.expected_harvest_date,
        price_per_kg=payload.price_per_kg,
        description=payload.description,
        reserved_quantity_kg=0.0,
    )
    db.add(listing)
    db.commit()
    db.refresh(listing)
    return _listing_out(db, listing)


@router.get("/listings", response_model=list[ListingOut])
def my_listings(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.FARMER)),
):
    if not current_user.farm:
        return []
    listings = db.query(ProduceListing).filter(ProduceListing.farm_id == current_user.farm.id).all()
    return [_listing_out(db, l) for l in listings]


@router.get("/listings/all", response_model=list[ListingOut])
def all_listings(
    crop: str | None = Query(None),
    city: str | None = Query(None),
    quality: str | None = Query(None),
    max_price: float | None = Query(None),
    sort: str = Query("newest", pattern="^(newest|price_asc|price_desc|quantity_desc)$"),
    db: Session = Depends(get_db),
):
    query = db.query(ProduceListing).filter(ProduceListing.is_available == True)
    if crop:
        from app.services.produce_catalog import normalize_produce

        query = query.filter(ProduceListing.produce_id == normalize_produce(crop))
    if quality:
        query = query.filter(ProduceListing.quality_grade == quality)
    if max_price is not None:
        query = query.filter(ProduceListing.price_per_kg <= max_price)
    if sort == "price_asc":
        query = query.order_by(ProduceListing.price_per_kg.asc().nullslast())
    elif sort == "price_desc":
        query = query.order_by(ProduceListing.price_per_kg.desc().nullslast())
    elif sort == "quantity_desc":
        query = query.order_by(ProduceListing.quantity_kg.desc())
    else:
        query = query.order_by(ProduceListing.created_at.desc())

    listings = query.all()
    result_map = {}
    farms = {f.id: f for f in db.query(Farm).all()}
    owners = {u.id: u for u in db.query(User).all()}
    for l in listings:
        if l.available_quantity_kg <= 0:
            continue
        farm = farms.get(l.farm_id)
        owner = owners.get(farm.owner_id) if farm else None
        if city and (not farm or city.lower() not in (farm.location_name or "").lower()):
            continue
        result_map[l.id] = _listing_out(db, l)
    return list(result_map.values())


@router.get("/listings/{listing_id}", response_model=ListingDetailOut)
def listing_detail(listing_id: int, db: Session = Depends(get_db)):
    listing = db.query(ProduceListing).filter(ProduceListing.id == listing_id).first()
    if not listing:
        raise HTTPException(status_code=404, detail="Listing not found")
    farm = db.query(Farm).filter(Farm.id == listing.farm_id).first()
    owner = db.query(User).filter(User.id == farm.owner_id).first() if farm else None
    return ListingDetailOut(
        **{c.name: getattr(listing, c.name) for c in listing.__table__.columns},
        available_quantity_kg=listing.available_quantity_kg,
        farmer_name=owner.full_name if owner else None,
        location_name=farm.location_name if farm else None,
        farmer_id=farm.owner_id if farm else None,
        district=farm.district if farm else None,
        state=farm.state if farm else None,
    )


@router.patch("/listings/{listing_id}", response_model=ListingOut)
def update_listing(
    listing_id: int,
    payload: ListingUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.FARMER)),
):
    if not current_user.farm:
        raise HTTPException(status_code=404, detail="Farm not found")
    listing = db.query(ProduceListing).filter(
        ProduceListing.id == listing_id, ProduceListing.farm_id == current_user.farm.id
    ).first()
    if not listing:
        raise HTTPException(status_code=404, detail="Listing not found")
    updates = payload.model_dump(exclude_unset=True)
    if "quantity_kg" in updates:
        new_qty = updates["quantity_kg"]
        if new_qty is not None and new_qty < (listing.reserved_quantity_kg or 0.0):
            raise HTTPException(
                status_code=400,
                detail="Cannot reduce quantity below already-committed stock",
            )
    for field, value in updates.items():
        setattr(listing, field, value)
    if (listing.quantity_kg or 0) <= 0:
        listing.is_available = False
    elif listing.available_quantity_kg > 0:
        listing.is_available = True
    db.commit()
    db.refresh(listing)
    return _listing_out(db, listing)


@router.delete("/listings/{listing_id}")
def delete_listing(
    listing_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.FARMER)),
):
    if not current_user.farm:
        raise HTTPException(status_code=404, detail="Farm not found")
    listing = db.query(ProduceListing).filter(
        ProduceListing.id == listing_id, ProduceListing.farm_id == current_user.farm.id
    ).first()
    if not listing:
        raise HTTPException(status_code=404, detail="Listing not found")
    if (listing.reserved_quantity_kg or 0.0) > 0:
        raise HTTPException(
            status_code=400,
            detail="Cannot delete listing with active committed B2B reservations",
        )
    db.delete(listing)
    db.commit()
    return {"status": "deleted", "id": listing_id}


@router.get("/{farmer_id}/profile", response_model=FarmerProfileOut)
def farmer_profile(farmer_id: int, db: Session = Depends(get_db)):
    farmer = db.query(User).filter(User.id == farmer_id, User.role == UserRole.FARMER).first()
    if not farmer:
        raise HTTPException(status_code=404, detail="Farmer not found")
    farm = db.query(Farm).filter(Farm.owner_id == farmer.id).first()
    active = (
        db.query(ProduceListing)
        .filter(ProduceListing.farm_id == farm.id, ProduceListing.is_available == True)
        .count()
        if farm
        else 0
    )
    return FarmerProfileOut(
        farmer_id=farmer.id,
        full_name=farmer.full_name,
        farm_name=farm.name if farm else None,
        location_name=farm.location_name if farm else None,
        district=farm.district if farm else None,
        state=farm.state if farm else None,
        is_verified=farmer.is_verified,
        member_since=farmer.created_at,
        active_listings=active,
    )
