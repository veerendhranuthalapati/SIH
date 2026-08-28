"""Seed DEMO data for KISANLINK AI.

All market prices below are SYNTHETIC DEMO DATA (source='seed_demo') modeled on
typical Karnataka / Telangana mandi price levels. Replace with an AGMARKNET
ingestion pipeline before any production use.
"""

import random
from datetime import datetime, timedelta

from app.ai.price_forecast import MONTHLY_SEASONALITY, seasonal_factor
from app.auth import get_password_hash
from app.database import SessionLocal, engine, Base
from app.models import (
    Farm,
    Market,
    MarketPrice,
    ProduceListing,
    ProcurementRequest,
    User,
    UserRole,
)

HISTORY_DAYS = 45

MARKETS = [
    {"name": "Yeshwanthpur APMC", "city": "Bengaluru", "district": "Bengaluru Urban", "state": "Karnataka", "latitude": 13.0284, "longitude": 77.5408},
    {"name": "Mysuru APMC", "city": "Mysuru", "district": "Mysuru", "state": "Karnataka", "latitude": 12.3086, "longitude": 76.6539},
    {"name": "Hubballi APMC", "city": "Hubballi", "district": "Dharwad", "state": "Karnataka", "latitude": 15.3647, "longitude": 75.1240},
    {"name": "Chitradurga APMC", "city": "Chitradurga", "district": "Chitradurga", "state": "Karnataka", "latitude": 14.2251, "longitude": 76.3980},
    {"name": "Davanagere APMC", "city": "Davanagere", "district": "Davanagere", "state": "Karnataka", "latitude": 14.4644, "longitude": 75.9216},
    {"name": "Gaddiannaram Market", "city": "Hyderabad", "district": "Hyderabad", "state": "Telangana", "latitude": 17.3850, "longitude": 78.4867},
]

# Modal base prices (Rs/kg) per crop per city — synthetic demo calibration.
BASE_PRICES = {
    "Tomato": {"Bengaluru": 22, "Mysuru": 25, "Hubballi": 20, "Chitradurga": 21, "Davanagere": 19, "Hyderabad": 28},
    "Onion": {"Bengaluru": 18, "Mysuru": 16, "Hubballi": 17, "Chitradurga": 15, "Davanagere": 16, "Hyderabad": 22},
    "Potato": {"Bengaluru": 20, "Mysuru": 22, "Hubballi": 18, "Chitradurga": 19, "Davanagere": 18, "Hyderabad": 24},
}

BASE_ARRIVALS_TONS = {"Tomato": 18, "Onion": 25, "Potato": 20}


def seed():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    if db.query(User).first():
        db.close()
        print("Database already seeded.")
        return

    random.seed(42)

    users = [
        User(email="ravi@kisanlink.demo", hashed_password=get_password_hash("demo123"), full_name="Ravi Kumar", phone="9876543210", role=UserRole.FARMER, is_verified=True, preferred_language="kn"),
        User(email="farmer_a@kisanlink.demo", hashed_password=get_password_hash("demo123"), full_name="Farmer A (Shankar)", role=UserRole.FARMER, is_verified=True),
        User(email="farmer_b@kisanlink.demo", hashed_password=get_password_hash("demo123"), full_name="Farmer B (Lakshmi)", role=UserRole.FARMER, is_verified=True),
        User(email="farmer_c@kisanlink.demo", hashed_password=get_password_hash("demo123"), full_name="Farmer C (Govind)", role=UserRole.FARMER, is_verified=True),
        User(email="consumer@kisanlink.demo", hashed_password=get_password_hash("demo123"), full_name="Priya Sharma", role=UserRole.CONSUMER, is_verified=True),
        User(email="buyer@kisanlink.demo", hashed_password=get_password_hash("demo123"), full_name="FreshFoods Processing Pvt Ltd", role=UserRole.B2B_BUYER, is_verified=True),
        User(email="logistics@kisanlink.demo", hashed_password=get_password_hash("demo123"), full_name="SwiftAgro Logistics", role=UserRole.LOGISTICS, is_verified=True, vehicle_type="Truck (19-tonne)", vehicle_capacity_kg=19000, service_region="Karnataka", rating=4.7),
        User(email="admin@kisanlink.demo", hashed_password=get_password_hash("demo123"), full_name="Platform Admin", role=UserRole.ADMIN, is_verified=True),
    ]
    db.add_all(users)
    db.flush()

    ravi, fa, fb, fc = users[0], users[1], users[2], users[3]

    farms = [
        Farm(owner_id=ravi.id, name="Ravi's Organic Farm", location_name="Mysuru, Karnataka", district="Mysuru", state="Karnataka", latitude=12.2958, longitude=76.6394, acreage=5.0, description="Organic tomato cultivation"),
        Farm(owner_id=fa.id, name="Shankar Farm", location_name="Nanjangud, Karnataka", district="Mysuru", state="Karnataka", latitude=12.1186, longitude=76.6843, acreage=3.0),
        Farm(owner_id=fb.id, name="Lakshmi Farm", location_name="Hunsur, Karnataka", district="Mysuru", state="Karnataka", latitude=12.3072, longitude=76.2900, acreage=4.0),
        Farm(owner_id=fc.id, name="Govind Farm", location_name="KR Nagar, Karnataka", district="Mysuru", state="Karnataka", latitude=12.4200, longitude=76.3800, acreage=2.5),
    ]
    db.add_all(farms)
    db.flush()

    harvest = datetime.utcnow() + timedelta(days=5)
    listings = [
        ProduceListing(farm_id=farms[0].id, crop_name="Tomato", produce_id="Tomato", quantity_kg=1500, reserved_quantity_kg=0.0, quality_grade="A", expected_harvest_date=harvest, price_per_kg=24.0, description="Grade-A organic tomatoes"),
        ProduceListing(farm_id=farms[1].id, crop_name="Tomato", produce_id="Tomato", quantity_kg=1500, reserved_quantity_kg=0.0, quality_grade="A", expected_harvest_date=harvest, price_per_kg=23.0),
        ProduceListing(farm_id=farms[2].id, crop_name="Tomato", produce_id="Tomato", quantity_kg=2000, reserved_quantity_kg=0.0, quality_grade="A", expected_harvest_date=harvest, price_per_kg=22.5),
        ProduceListing(farm_id=farms[3].id, crop_name="Tomato", produce_id="Tomato", quantity_kg=1500, reserved_quantity_kg=0.0, quality_grade="A", expected_harvest_date=harvest, price_per_kg=23.5),
    ]
    db.add_all(listings)

    markets = [Market(**m) for m in MARKETS]
    db.add_all(markets)
    db.flush()

    today = datetime.utcnow()
    count = 0
    for day in range(HISTORY_DAYS, 0, -1):
        date = today - timedelta(days=day)
        month_idx = date.month - 1
        for market in markets:
            for crop, city_prices in BASE_PRICES.items():
                seasonal = MONTHLY_SEASONALITY[crop.lower()][month_idx]
                noise = 1 + random.uniform(-0.08, 0.08)
                modal = round(city_prices[market.city] * seasonal * noise, 2)
                arrivals = round(BASE_ARRIVALS_TONS[crop] * (1 + random.uniform(-0.25, 0.25)), 1)
                db.add(
                    MarketPrice(
                        market_id=market.id,
                        crop_name=crop,
                        quality_grade="A",
                        price_per_kg=modal,
                        price_min=round(modal * random.uniform(0.84, 0.92), 2),
                        price_max=round(modal * random.uniform(1.10, 1.22), 2),
                        recorded_date=date,
                        arrivals_tons=arrivals,
                        source="seed_demo",
                    )
                )
                count += 1

    buyer = users[5]
    db.add(
        ProcurementRequest(
            buyer_id=buyer.id,
            crop_name="Tomato",
            quantity_kg=5000,
            quality_grade="A",
            target_region="Karnataka",
            delivery_deadline=datetime.utcnow() + timedelta(days=10),
            max_price_per_kg=30.0,
            status="open",
            notes="Need 5,000 kg Grade-A tomatoes for processing unit",
        )
    )

    db.commit()

    _register_models(db)

    db.close()
    print("=" * 60)
    print("DEMO DATA SEEDED — all market prices are synthetic (source=seed_demo)")
    print(f"Markets: {len(markets)} | Crops: {len(BASE_PRICES)} | Price rows: {count} ({HISTORY_DAYS} days)")
    print("=" * 60)
    print("Login: ravi@kisanlink.demo / demo123 (Farmer)")
    print("       buyer@kisanlink.demo / demo123 (B2B Buyer)")
    print("       consumer@kisanlink.demo / demo123 (Consumer)")
    print("       admin@kisanlink.demo / demo123 (Admin)")


def _register_models(db) -> None:
    """Measure baseline models on the seeded data and register versions.

    Metrics are computed, not claimed. Skipped if the registry is already
    populated (e.g. app restart on an existing database).
    """
    from sqlalchemy.orm import Session as _Session

    from app.ai.evaluation import run_all_evaluations
    from app.ai.model_registry import register_model
    from app.models import MLModel

    if db.query(MLModel).count() > 0:
        return

    session = _Session(bind=db.get_bind())
    try:
        metrics = run_all_evaluations(session)
        dataset_version = "seed_demo_2026-08"
        price_m = metrics["price_backtest"]
        register_model(
            session, "price", "baseline_ma_trend_seasonal", "1.0",
            metrics=price_m, dataset_version=dataset_version,
            notes="Moving average + trend + monthly seasonality. Deterministic.",
        )
        match_m = metrics["matching"]
        register_model(
            session, "matching", "deterministic_rule_score", "1.0",
            metrics=match_m, dataset_version=dataset_version,
            notes="Rule-based scoring (crop/quantity/quality/deadline/distance/budget).",
        )
        rec_m = metrics["recommendation_value"]
        register_model(
            session, "demand", "baseline_arrivals_trend", "1.0",
            metrics={"status": "proxy_only", "note": "No demand ground truth in demo data; index is arrivals-based."},
            dataset_version=dataset_version,
            notes="Arrivals-trend demand index. No measured accuracy (no labels).",
        )
        register_model(
            session, "window", "baseline_price_demand_freshness", "1.0",
            metrics=rec_m, dataset_version=dataset_version,
            notes="Window = argmax(price x demand x freshness decay).",
        )
        print("Model registry initialized with measured baseline metrics.")
    finally:
        session.close()


if __name__ == "__main__":
    seed()
