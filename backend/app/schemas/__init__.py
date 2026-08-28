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
    farm_name: str | None = None
    farm_location: str | None = None
    primary_produce: str | None = None
    company_name: str | None = None
    contact_person: str | None = None
    service_area: str | None = None
    business_type: str | None = None
    fleet_info: str | None = None
    vehicle_type: str | None = None
    vehicle_capacity_kg: float | None = None
    acreage: float | None = None
    district: str | None = None
    state: str | None = None

    @field_validator("role")
    @classmethod
    def _no_public_admin(cls, role: UserRole) -> UserRole:
        if role == UserRole.ADMIN:
            raise ValueError("Admin role cannot be self-registered")
        return role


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
    produce_id: str = ""
    crop_name: str
    quantity_kg: float
    reserved_quantity_kg: float = 0.0
    available_quantity_kg: float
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
    allocated_quantity_kg: float = 0.0
    remaining_quantity_kg: float = 0.0
    quality_grade: str
    target_region: str
    delivery_deadline: datetime
    max_price_per_kg: float | None
    status: str
    buyer_name: str | None = None

    model_config = {"from_attributes": True}


class ProviderOut(BaseModel):
    id: int
    name: str
    vehicle_type: str | None = None
    capacity_kg: float | None = None
    service_region: str | None = None
    rating: float | None = None
    available_capacity_kg: float = 0.0
    feasible: bool = True


class ProviderSelectIn(BaseModel):
    provider_id: int


class SupplyProposalIn(BaseModel):
    quantity_kg: float
    price_per_kg: float | None = None
    listing_id: int | None = None


class OrderCreate(BaseModel):
    listing_id: int
    quantity_kg: float
    delivery_type: str = "delivery"
    destination_address: str | None = None


class FarmerDispatchIn(BaseModel):
    listing_id: int
    quantity_kg: float
    market_city: str
    price_per_kg: float
    logistics_cost_per_kg: float = 1.8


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
    procurement_id: int | None = None
    logistics_provider_id: int | None = None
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
    prices_data: list[dict] | None = None
    weather_data: dict | None = None
    orders_data: list[dict] | None = None
    buyers_data: list[dict] | None = None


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


class RankingWeightsIn(BaseModel):
    net_realization: float = Field(default=0.45, ge=0)
    demand: float = Field(default=0.20, ge=0)
    logistics: float = Field(default=0.15, ge=0)
    confidence: float = Field(default=0.10, ge=0)
    timing: float = Field(default=0.10, ge=0)


class MarketOpportunitiesRequest(BaseModel):
    crop_name: str = Field(min_length=1)
    quantity_kg: float = Field(gt=0)
    quality_grade: str = "A"
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    location_name: str | None = None
    expected_harvest_date: datetime
    ranking_weights: RankingWeightsIn | None = None

    _tz = field_validator("expected_harvest_date", mode="after")(_naive_utc)


class RankedMarketOut(BaseModel):
    market_name: str
    city: str
    district: str | None = None
    state: str | None = None
    latitude: float
    longitude: float
    expected_price_per_kg: float
    price_trend: str
    distance_km: float
    logistics_cost_per_kg: float
    logistics_cost_total: float
    gross_revenue_total: float
    transaction_cost_total: float
    net_realization_per_kg: float
    net_realization_total: float
    demand_score: float
    confidence: float
    risk_score: float
    risk_label: str
    rank_score: float
    rank_components: dict = {}
    rank: int = 0
    reasons: list[str] = []
    data_stale: bool = False
    default_estimate: bool = False
    latest_price_date: datetime | None = None


class MarketOpportunitiesResponse(BaseModel):
    status: str = "ok"
    recommended_market: RankedMarketOut | None = None
    alternatives: list[RankedMarketOut] = []
    comparison: list[RankedMarketOut] = []
    weights_used: dict = {}
    formula: str = ""
    explanation: str = ""
    excluded_markets: list[dict] = []
    recommended_channel: str | None = None
    recommended_buyer: str | None = None
    selling_window: dict | None = None
    models_used: dict = {}
    disclaimer: str = ""


class ScenarioRequest(BaseModel):
    quantity_kg: float = Field(gt=0)
    expected_price_per_kg: float = Field(ge=0)
    quality_grade: str = "A"
    channel: str = "b2c"
    distance_km: float | None = Field(default=None, ge=0)
    logistics_cost_per_kg: float | None = Field(default=None, ge=0)
    logistics_rate_per_km_per_kg: float | None = Field(default=None, gt=0)
    platform_fee_percent: float | None = Field(default=None, ge=0, le=15)
    crop_name: str | None = None
    sale_date: datetime | None = None
    expected_harvest_date: datetime | None = None

    @field_validator("channel")
    @classmethod
    def _valid_channel(cls, v: str) -> str:
        v = v.lower().strip()
        if v not in ("b2c", "b2b"):
            raise ValueError("channel must be 'b2c' or 'b2b'")
        return v

    _tz_sale = field_validator("sale_date", mode="after")(_naive_utc)
    _tz_harvest = field_validator("expected_harvest_date", mode="after")(_naive_utc)


class ScenarioResponse(BaseModel):
    scenario: dict
    seasonality_note: str | None = None
    disclaimer: str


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
