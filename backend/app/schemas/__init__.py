from datetime import datetime, timezone
from enum import Enum

from pydantic import BaseModel, EmailStr, Field, field_validator


def _naive_utc(v: datetime) -> datetime:
    if v.tzinfo is not None:
        v = v.astimezone(timezone.utc).replace(tzinfo=None)
    return v


class UserRole(str, Enum):
    FARMER = "farmer"
    CONSUMER = "consumer"
    B2B_BUYER = "b2b_buyer"
    LOGISTICS = "logistics"
    ADMIN = "admin"


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    full_name: str
    phone: str | None = None
    role: UserRole = UserRole.FARMER
    preferred_language: str = "en"


class UserOut(BaseModel):
    id: int
    email: str
    full_name: str
    phone: str | None
    role: UserRole
    preferred_language: str
    is_verified: bool

    model_config = {"from_attributes": True}


class LoginRequest(BaseModel):
    email: str
    password: str


class FarmCreate(BaseModel):
    name: str
    location_name: str
    district: str
    state: str
    latitude: float
    longitude: float
    acreage: float | None = None
    description: str | None = None


class FarmOut(BaseModel):
    id: int
    name: str
    location_name: str
    district: str
    state: str
    latitude: float
    longitude: float
    acreage: float | None

    model_config = {"from_attributes": True}


class ListingCreate(BaseModel):
    crop_name: str
    quantity_kg: float
    quality_grade: str = "A"
    expected_harvest_date: datetime
    price_per_kg: float | None = None
    description: str | None = None

    _tz = field_validator("expected_harvest_date", mode="after")(_naive_utc)


class ListingUpdate(BaseModel):
    quantity_kg: float | None = None
    quality_grade: str | None = None
    expected_harvest_date: datetime | None = None
    price_per_kg: float | None = None
    is_available: bool | None = None
    description: str | None = None

    _tz = field_validator("expected_harvest_date", mode="after")(_naive_utc)


class ListingOut(BaseModel):
    id: int
    crop_name: str
    quantity_kg: float
    quality_grade: str
    expected_harvest_date: datetime
    price_per_kg: float | None
    is_available: bool
    farm_id: int
    farmer_name: str | None = None
    location_name: str | None = None

    model_config = {"from_attributes": True}


class ListingDetailOut(ListingOut):
    description: str | None = None
    created_at: datetime
    farmer_id: int | None = None
    district: str | None = None
    state: str | None = None


class FarmerProfileOut(BaseModel):
    farmer_id: int
    full_name: str
    farm_name: str | None = None
    location_name: str | None = None
    district: str | None = None
    state: str | None = None
    is_verified: bool
    member_since: datetime
    active_listings: int


class MarketPriceOut(BaseModel):
    id: int
    crop_name: str
    quality_grade: str
    price_per_kg: float
    price_min: float | None = None
    price_max: float | None = None
    unit: str
    recorded_date: datetime
    market_name: str
    market_city: str
    market_district: str | None = None
    market_state: str | None = None
    arrivals_tons: float | None
    source: str = "seed_demo"

    model_config = {"from_attributes": True}


class MarketSummaryOut(BaseModel):
    crop_name: str
    market_name: str
    city: str
    district: str | None = None
    state: str | None = None
    latest_modal_price: float
    avg7_price: float
    trend_pct: float
    latest_arrivals_tons: float | None = None
    recorded_date: datetime


class RecommendationOut(BaseModel):
    recommended_market: str
    recommended_market_city: str
    recommended_channel: str
    recommended_buyer: str | None
    selling_window_start: datetime
    selling_window_end: datetime
    expected_net_per_kg: float
    expected_net_total: float
    confidence: float
    explanation: str
    alternatives: list[dict]
    demand_forecast: dict
    price_forecast: dict
    net_realization_comparison: list[dict]


class ProcurementCreate(BaseModel):
    crop_name: str
    quantity_kg: float
    quality_grade: str = "A"
    target_region: str
    delivery_deadline: datetime
    max_price_per_kg: float | None = None
    notes: str | None = None

    _tz = field_validator("delivery_deadline", mode="after")(_naive_utc)


class ProcurementOut(BaseModel):
    id: int
    crop_name: str
    quantity_kg: float
    quality_grade: str
    target_region: str
    delivery_deadline: datetime
    max_price_per_kg: float | None
    status: str
    buyer_name: str | None = None

    model_config = {"from_attributes": True}


class OrderCreate(BaseModel):
    listing_id: int
    quantity_kg: float
    delivery_type: str = "delivery"
    destination_address: str | None = None


class OrderOut(BaseModel):
    id: int
    crop_name: str
    quantity_kg: float
    price_per_kg: float
    logistics_cost: float
    platform_fee: float
    total_amount: float
    status: str
    delivery_type: str
    created_at: datetime

    model_config = {"from_attributes": True}


class AggregationOut(BaseModel):
    id: int
    total_quantity_kg: float
    avg_price_per_kg: float
    status: str
    explanation: str | None
    items: list[dict]


class AggregationItemOut(BaseModel):
    id: int
    quantity_kg: float
    price_per_kg: float
    status: str
    responded_at: datetime | None = None
    farmer_name: str | None = None
    location: str | None = None


class MyAggregationOut(BaseModel):
    aggregation_id: int
    procurement_id: int
    crop_name: str
    target_region: str
    delivery_deadline: datetime
    total_quantity_kg: float
    avg_price_per_kg: float
    aggregation_status: str
    my_total_kg: float
    my_earnings: float
    items: list[AggregationItemOut]


class RouteOut(BaseModel):
    ordered_stops: list[dict]
    total_distance_km: float
    estimated_cost: float
    explanation: str
    vehicles_used: int = 1
    utilization_pct: float = 0.0
    warnings: list[str] = []


class VoiceRequest(BaseModel):
    text: str
    language: str = "en"


class VoiceResponseOut(BaseModel):
    transcript: str
    intent: str
    response_text: str
    language: str
    recommendation: RecommendationOut | None = None


class SellingStrategyRequest(BaseModel):
    crop_name: str
    quantity_kg: float = Field(gt=0)
    quality_grade: str = "A"
    latitude: float
    longitude: float
    location_name: str | None = None
    expected_harvest_date: datetime

    _tz = field_validator("expected_harvest_date", mode="after")(_naive_utc)


class MarketOpportunity(BaseModel):
    market_name: str
    city: str
    district: str | None = None
    state: str | None = None
    expected_price_per_kg: float
    distance_km: float
    logistics_cost_per_kg: float
    logistics_cost_total: float
    gross_realization_total: float
    transaction_cost_total: float
    net_realization_per_kg: float
    net_realization_total: float
    demand_score: float
    price_trend: str


class WindowCandidate(BaseModel):
    start: datetime
    end: datetime
    expected_price_per_kg: float
    score: float


class SellingStrategyResponse(BaseModel):
    recommended_market: MarketOpportunity
    recommended_channel: str
    recommended_buyer: str | None = None
    selling_window: dict
    recommended_selling_window: dict
    expected_price: float
    expected_logistics_cost: float
    expected_net_realization: float
    expected_net_realization_per_kg: float
    gross_realization_total: float
    transaction_cost_total: float
    demand_score: float
    price_trend: str
    confidence: float
    explanation: str
    reasons: list[str]
    alternatives: list[MarketOpportunity]
    comparison: list[MarketOpportunity]
    factors: list[dict] = []
    models_used: dict = {}


class OpportunityOut(BaseModel):
    procurement_id: int
    buyer_name: str
    crop_name: str
    quantity_kg: float
    quality_grade: str
    target_region: str
    delivery_deadline: datetime
    max_price_per_kg: float | None
    match_score: float
    my_quantity_kg: float
    distance_km: float | None = None
    explanation: str


class AdminStats(BaseModel):
    total_users: int
    total_farmers: int
    total_orders: int
    total_revenue: float
    open_procurements: int
    recent_recommendations: int
