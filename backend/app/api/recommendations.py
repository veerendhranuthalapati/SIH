from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.ai.recommendation_engine import generate_recommendation
from app.database import get_db
from app.deps import get_current_user, require_roles
from app.models import Farm, ProduceListing, RecommendationLog, User, UserRole
from app.schemas import RecommendationOut

router = APIRouter(prefix="/recommendations", tags=["recommendations"])


def _to_out(rec) -> RecommendationOut:
    return RecommendationOut(
        recommended_market=rec.recommended_market,
        recommended_market_city=rec.recommended_market_city,
        recommended_channel=rec.recommended_channel,
        recommended_buyer=rec.recommended_buyer,
        selling_window_start=rec.selling_window_start,
        selling_window_end=rec.selling_window_end,
        expected_net_per_kg=rec.expected_net_per_kg,
        expected_net_total=rec.expected_net_total,
        confidence=rec.confidence,
        explanation=rec.explanation,
        alternatives=rec.alternatives,
        demand_forecast=rec.demand_forecast,
        price_forecast=rec.price_forecast,
        net_realization_comparison=rec.net_realization_comparison,
    )


@router.get("/listing/{listing_id}", response_model=RecommendationOut)
def recommend_for_listing(
    listing_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.FARMER, UserRole.ADMIN)),
):
    listing = db.query(ProduceListing).filter(ProduceListing.id == listing_id).first()
    if not listing:
        raise HTTPException(status_code=404, detail="Listing not found")
    farm = db.query(Farm).filter(Farm.id == listing.farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")

    rec = generate_recommendation(
        db,
        listing.crop_name,
        listing.quantity_kg,
        listing.quality_grade,
        listing.expected_harvest_date,
        farm.latitude,
        farm.longitude,
        farm.owner_id,
    )

    log = RecommendationLog(
        farmer_id=farm.owner_id,
        listing_id=listing.id,
        crop_name=listing.crop_name,
        quantity_kg=listing.quantity_kg,
        recommended_market=rec.recommended_market,
        recommended_channel=rec.recommended_channel,
        selling_window_start=rec.selling_window_start,
        selling_window_end=rec.selling_window_end,
        expected_net_per_kg=rec.expected_net_per_kg,
        expected_net_total=rec.expected_net_total,
        confidence=rec.confidence,
        explanation=rec.explanation,
    )
    db.add(log)
    db.commit()

    return _to_out(rec)


@router.post("/analyze", response_model=RecommendationOut)
def analyze(
    crop_name: str,
    quantity_kg: float,
    quality_grade: str = "A",
    latitude: float = 12.2958,
    longitude: float = 76.6394,
    days_to_harvest: int = 5,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    from datetime import datetime, timedelta

    harvest = datetime.utcnow() + timedelta(days=days_to_harvest)
    rec = generate_recommendation(
        db, crop_name, quantity_kg, quality_grade, harvest, latitude, longitude, current_user.id
    )
    return _to_out(rec)
