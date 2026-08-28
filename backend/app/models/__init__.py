import enum
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Enum, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class UserRole(str, enum.Enum):
    FARMER = "farmer"
    CONSUMER = "consumer"
    B2B_BUYER = "b2b_buyer"
    LOGISTICS = "logistics"
    ADMIN = "admin"


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    hashed_password: Mapped[str] = mapped_column(String(255))
    full_name: Mapped[str] = mapped_column(String(255))
    phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    role: Mapped[UserRole] = mapped_column(Enum(UserRole), index=True)
    preferred_language: Mapped[str] = mapped_column(String(10), default="en")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    # Logistics provider attributes (only populated for LOGISTICS role).
    vehicle_type: Mapped[str | None] = mapped_column(String(50), nullable=True)
    vehicle_capacity_kg: Mapped[float | None] = mapped_column(Float, nullable=True)
    service_region: Mapped[str | None] = mapped_column(String(255), nullable=True)
    rating: Mapped[float | None] = mapped_column(Float, nullable=True)

    farm: Mapped["Farm | None"] = relationship(back_populates="owner", uselist=False)
    orders_as_buyer: Mapped[list["Order"]] = relationship(
        back_populates="buyer", foreign_keys="Order.buyer_id"
    )


class Farm(Base):
    __tablename__ = "farms"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"), unique=True)
    name: Mapped[str] = mapped_column(String(255))
    location_name: Mapped[str] = mapped_column(String(255))
    district: Mapped[str] = mapped_column(String(100))
    state: Mapped[str] = mapped_column(String(100))
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    acreage: Mapped[float | None] = mapped_column(Float, nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)

    owner: Mapped[User] = relationship(back_populates="farm")
    listings: Mapped[list["ProduceListing"]] = relationship(back_populates="farm")


class ProduceListing(Base):
    __tablename__ = "produce_listings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    farm_id: Mapped[int] = mapped_column(ForeignKey("farms.id"), index=True)
    produce_id: Mapped[str] = mapped_column(String(100), index=True, default="")
    crop_name: Mapped[str] = mapped_column(String(100), index=True)
    quantity_kg: Mapped[float] = mapped_column(Float)
    reserved_quantity_kg: Mapped[float] = mapped_column(Float, default=0.0)
    quality_grade: Mapped[str] = mapped_column(String(20), default="A")
    expected_harvest_date: Mapped[datetime] = mapped_column(DateTime)
    price_per_kg: Mapped[float | None] = mapped_column(Float, nullable=True)
    is_available: Mapped[bool] = mapped_column(Boolean, default=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    farm: Mapped[Farm] = relationship(back_populates="listings")

    @property
    def available_quantity_kg(self) -> float:
        """Uncommitted stock still sellable: total declared minus reserved.

        This is the single source of truth consumed by B2C orders, B2B
        matching and aggregation so the same kg can never be double sold.
        """
        return (self.quantity_kg or 0.0) - (self.reserved_quantity_kg or 0.0)


class Market(Base):
    __tablename__ = "markets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(255))
    city: Mapped[str] = mapped_column(String(100), index=True)
    district: Mapped[str] = mapped_column(String(100), default="")
    state: Mapped[str] = mapped_column(String(100))
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    market_type: Mapped[str] = mapped_column(String(50), default="mandi")

    prices: Mapped[list["MarketPrice"]] = relationship(back_populates="market")


class MarketPrice(Base):
    __tablename__ = "market_prices"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    market_id: Mapped[int] = mapped_column(ForeignKey("markets.id"), index=True)
    crop_name: Mapped[str] = mapped_column(String(100), index=True)
    quality_grade: Mapped[str] = mapped_column(String(20), default="A")
    price_per_kg: Mapped[float] = mapped_column(Float)
    price_min: Mapped[float | None] = mapped_column(Float, nullable=True)
    price_max: Mapped[float | None] = mapped_column(Float, nullable=True)
    unit: Mapped[str] = mapped_column(String(20), default="kg")
    recorded_date: Mapped[datetime] = mapped_column(DateTime, index=True)
    arrivals_tons: Mapped[float | None] = mapped_column(Float, nullable=True)
    source: Mapped[str] = mapped_column(String(50), default="seed_demo")

    market: Mapped[Market] = relationship(back_populates="prices")


class ProcurementRequest(Base):
    __tablename__ = "procurement_requests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    buyer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    crop_name: Mapped[str] = mapped_column(String(100))
    quantity_kg: Mapped[float] = mapped_column(Float)
    allocated_quantity_kg: Mapped[float] = mapped_column(Float, default=0.0)
    quality_grade: Mapped[str] = mapped_column(String(20), default="A")
    target_region: Mapped[str] = mapped_column(String(255))
    delivery_deadline: Mapped[datetime] = mapped_column(DateTime)
    max_price_per_kg: Mapped[float | None] = mapped_column(Float, nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="open")
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    buyer: Mapped[User] = relationship(foreign_keys=[buyer_id])
    aggregations: Mapped[list["SupplyAggregation"]] = relationship(back_populates="procurement")

    @property
    def remaining_quantity_kg(self) -> float:
        return max(0.0, (self.quantity_kg or 0.0) - (self.allocated_quantity_kg or 0.0))


class SupplyAggregation(Base):
    __tablename__ = "supply_aggregations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    procurement_id: Mapped[int] = mapped_column(ForeignKey("procurement_requests.id"))
    total_quantity_kg: Mapped[float] = mapped_column(Float)
    avg_price_per_kg: Mapped[float] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String(50), default="proposed")
    explanation: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    procurement: Mapped[ProcurementRequest] = relationship(back_populates="aggregations")
    items: Mapped[list["AggregationItem"]] = relationship(back_populates="aggregation")


class AggregationItem(Base):
    __tablename__ = "aggregation_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    aggregation_id: Mapped[int] = mapped_column(ForeignKey("supply_aggregations.id"))
    listing_id: Mapped[int] = mapped_column(ForeignKey("produce_listings.id"))
    farmer_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    quantity_kg: Mapped[float] = mapped_column(Float)
    price_per_kg: Mapped[float] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String(20), default="pending")
    accepted_quantity_kg: Mapped[float] = mapped_column(Float, default=0.0)
    responded_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    aggregation: Mapped[SupplyAggregation] = relationship(back_populates="items")
    listing: Mapped[ProduceListing] = relationship()
    farmer: Mapped[User] = relationship(foreign_keys=[farmer_id])


class OrderStatus(str, enum.Enum):
    PENDING = "pending"
    CONFIRMED = "confirmed"
    PROCESSING = "processing"
    PICKUP = "pickup"
    PICKUP_SCHEDULED = "pickup_scheduled"
    IN_TRANSIT = "in_transit"
    DELIVERED = "delivered"
    CANCELLED = "cancelled"


ORDER_STATUS_FLOW: dict["OrderStatus", set["OrderStatus"]] = {
    OrderStatus.PENDING: {OrderStatus.CONFIRMED, OrderStatus.CANCELLED},
    OrderStatus.CONFIRMED: {OrderStatus.PROCESSING, OrderStatus.PICKUP, OrderStatus.PICKUP_SCHEDULED, OrderStatus.CANCELLED},
    OrderStatus.PROCESSING: {OrderStatus.PICKUP, OrderStatus.PICKUP_SCHEDULED, OrderStatus.CANCELLED},
    OrderStatus.PICKUP: {OrderStatus.IN_TRANSIT, OrderStatus.CANCELLED},
    OrderStatus.PICKUP_SCHEDULED: {OrderStatus.PICKUP, OrderStatus.IN_TRANSIT, OrderStatus.CANCELLED},
    OrderStatus.IN_TRANSIT: {OrderStatus.DELIVERED},
    OrderStatus.DELIVERED: set(),
    OrderStatus.CANCELLED: set(),
}


class Order(Base):
    __tablename__ = "orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    buyer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    seller_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    listing_id: Mapped[int | None] = mapped_column(ForeignKey("produce_listings.id"), nullable=True)
    procurement_id: Mapped[int | None] = mapped_column(ForeignKey("procurement_requests.id"), nullable=True)
    aggregation_id: Mapped[int | None] = mapped_column(ForeignKey("supply_aggregations.id"), nullable=True)
    crop_name: Mapped[str] = mapped_column(String(100))
    quantity_kg: Mapped[float] = mapped_column(Float)
    price_per_kg: Mapped[float] = mapped_column(Float)
    logistics_cost: Mapped[float] = mapped_column(Float, default=0)
    platform_fee: Mapped[float] = mapped_column(Float, default=0)
    total_amount: Mapped[float] = mapped_column(Float)
    status: Mapped[OrderStatus] = mapped_column(Enum(OrderStatus), default=OrderStatus.PENDING)
    delivery_type: Mapped[str] = mapped_column(String(50), default="delivery")
    logistics_provider_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    destination_address: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    buyer: Mapped[User] = relationship(back_populates="orders_as_buyer", foreign_keys=[buyer_id])
    listing: Mapped[ProduceListing | None] = relationship()
    shipments: Mapped[list["Shipment"]] = relationship(back_populates="order")


class ShipmentStatus(str, enum.Enum):
    ASSIGNED = "assigned"
    PICKED_UP = "picked_up"
    IN_TRANSIT = "in_transit"
    DELIVERED = "delivered"
    CANCELLED = "cancelled"


class Shipment(Base):
    __tablename__ = "shipments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"), index=True)
    logistics_provider_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    pickup_latitude: Mapped[float] = mapped_column(Float)
    pickup_longitude: Mapped[float] = mapped_column(Float)
    delivery_latitude: Mapped[float] = mapped_column(Float)
    delivery_longitude: Mapped[float] = mapped_column(Float)
    pickup_location_name: Mapped[str] = mapped_column(String(255))
    delivery_location_name: Mapped[str] = mapped_column(String(255))
    sequence_order: Mapped[int] = mapped_column(Integer, default=0)
    distance_km: Mapped[float] = mapped_column(Float, default=0)
    estimated_cost: Mapped[float] = mapped_column(Float, default=0)
    status: Mapped[ShipmentStatus] = mapped_column(Enum(ShipmentStatus), default=ShipmentStatus.ASSIGNED)
    route_json: Mapped[str | None] = mapped_column(Text, nullable=True)

    order: Mapped[Order] = relationship(back_populates="shipments")


class RecommendationLog(Base):
    __tablename__ = "recommendation_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    farmer_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    listing_id: Mapped[int | None] = mapped_column(ForeignKey("produce_listings.id"), nullable=True)
    crop_name: Mapped[str] = mapped_column(String(100))
    quantity_kg: Mapped[float] = mapped_column(Float)
    recommended_market: Mapped[str] = mapped_column(String(255))
    recommended_channel: Mapped[str] = mapped_column(String(50))
    selling_window_start: Mapped[datetime] = mapped_column(DateTime)
    selling_window_end: Mapped[datetime] = mapped_column(DateTime)
    expected_net_per_kg: Mapped[float] = mapped_column(Float)
    expected_net_total: Mapped[float] = mapped_column(Float)
    confidence: Mapped[float] = mapped_column(Float)
    explanation: Mapped[str] = mapped_column(Text)
    alternatives_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    type: Mapped[str] = mapped_column(String(50))
    title: Mapped[str] = mapped_column(String(255))
    body: Mapped[str | None] = mapped_column(Text, nullable=True)
    link_path: Mapped[str | None] = mapped_column(String(255), nullable=True)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class MLModel(Base):
    """Model registry entry — one row per (model_type, version)."""

    __tablename__ = "ml_models"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    model_type: Mapped[str] = mapped_column(String(50))  # price|demand|matching|window
    model_name: Mapped[str] = mapped_column(String(100))
    version: Mapped[str] = mapped_column(String(20))
    training_date: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    metrics_json: Mapped[str | None] = mapped_column(Text, nullable=True)  # measured metrics only
    dataset_version: Mapped[str] = mapped_column(String(100), default="unknown")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class MLPredictionLog(Base):
    """Per-prediction audit log for the admin ML dashboard."""

    __tablename__ = "ml_prediction_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    model_name: Mapped[str] = mapped_column(String(100))
    version: Mapped[str] = mapped_column(String(20))
    model_type: Mapped[str] = mapped_column(String(50))
    confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    success: Mapped[bool] = mapped_column(Boolean, default=True)
    error_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    latency_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
