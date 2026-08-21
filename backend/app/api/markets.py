from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Market, MarketPrice
from app.schemas import MarketPriceOut, MarketSummaryOut

router = APIRouter(prefix="/markets", tags=["markets"])


@router.get("/prices", response_model=list[MarketPriceOut])
def get_regional_prices(
    crop: str | None = Query(None),
    city: str | None = Query(None),
    days: int = Query(30, ge=1, le=365),
    db: Session = Depends(get_db),
):
    query = db.query(MarketPrice).join(Market)
    if crop:
        query = query.filter(MarketPrice.crop_name.ilike(f"%{crop}%"))
    if city:
        query = query.filter(Market.city.ilike(f"%{city}%"))
    prices = query.order_by(MarketPrice.recorded_date.desc()).limit(days * 20).all()
    return [
        MarketPriceOut(
            id=p.id,
            crop_name=p.crop_name,
            quality_grade=p.quality_grade,
            price_per_kg=p.price_per_kg,
            price_min=p.price_min,
            price_max=p.price_max,
            unit=p.unit,
            recorded_date=p.recorded_date,
            market_name=p.market.name,
            market_city=p.market.city,
            market_district=p.market.district,
            market_state=p.market.state,
            arrivals_tons=p.arrivals_tons,
            source=p.source,
        )
        for p in prices
    ]


@router.get("/summary", response_model=list[MarketSummaryOut])
def market_summaries(
    crop: str = Query(...),
    db: Session = Depends(get_db),
):
    summaries = []
    markets = db.query(Market).all()
    for m in markets:
        latest = (
            db.query(MarketPrice)
            .filter(MarketPrice.market_id == m.id, MarketPrice.crop_name.ilike(crop))
            .order_by(MarketPrice.recorded_date.desc())
            .first()
        )
        if not latest:
            continue
        week_ago = latest.recorded_date
        recent = (
            db.query(MarketPrice)
            .filter(
                MarketPrice.market_id == m.id,
                MarketPrice.crop_name.ilike(crop),
                MarketPrice.recorded_date >= _days_before(week_ago, 7),
            )
            .all()
        )
        older = (
            db.query(func.avg(MarketPrice.price_per_kg))
            .filter(
                MarketPrice.market_id == m.id,
                MarketPrice.crop_name.ilike(crop),
                MarketPrice.recorded_date < _days_before(week_ago, 7),
                MarketPrice.recorded_date >= _days_before(week_ago, 14),
            )
            .scalar()
        )
        avg7 = sum(p.price_per_kg for p in recent) / len(recent) if recent else latest.price_per_kg
        trend_pct = ((avg7 - older) / older * 100) if older else 0.0
        summaries.append(
            MarketSummaryOut(
                crop_name=latest.crop_name,
                market_name=m.name,
                city=m.city,
                district=m.district,
                state=m.state,
                latest_modal_price=latest.price_per_kg,
                avg7_price=round(avg7, 2),
                trend_pct=round(trend_pct, 1),
                latest_arrivals_tons=latest.arrivals_tons,
                recorded_date=latest.recorded_date,
            )
        )
    return summaries


def _days_before(dt, days: int):
    from datetime import timedelta

    return dt - timedelta(days=days)


@router.get("/list")
def list_markets(db: Session = Depends(get_db)):
    markets = db.query(Market).all()
    return [
        {
            "id": m.id,
            "name": m.name,
            "city": m.city,
            "district": m.district,
            "state": m.state,
            "latitude": m.latitude,
            "longitude": m.longitude,
        }
        for m in markets
    ]
