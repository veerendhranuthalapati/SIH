import logging
from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings

logger = logging.getLogger(__name__)


def _create_database_engine():
    """Create database engine with automatic graceful fallback to SQLite if PostgreSQL is unreachable."""
    if settings.use_sqlite:
        return create_engine(
            settings.sqlalchemy_database_url,
            connect_args={"check_same_thread": False},
            pool_pre_ping=True,
        )

    try:
        eng = create_engine(
            settings.sqlalchemy_database_url,
            pool_pre_ping=True,
        )
        # Test connection immediately
        with eng.connect() as conn:
            pass
        return eng
    except Exception as e:
        logger.warning(
            "Could not connect to PostgreSQL at %s (%s). Falling back gracefully to SQLite for reliable deployment.",
            settings.database_url,
            e,
        )
        settings.use_sqlite = True
        return create_engine(
            f"sqlite:///{settings.sqlite_path}",
            connect_args={"check_same_thread": False},
            pool_pre_ping=True,
        )


engine = _create_database_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


_LIGHTWEIGHT_ADDITIONS: dict[str, list[tuple[str, str]]] = {
    "markets": [("district", "VARCHAR(100) DEFAULT ''")],
    "market_prices": [
        ("price_min", "FLOAT"),
        ("price_max", "FLOAT"),
        ("source", "VARCHAR(50) DEFAULT 'seed_demo'"),
    ],
    # Logistics-provider profile fields on User (added with the marketplace work).
    "users": [
        ("vehicle_type", "VARCHAR(50)"),
        ("vehicle_capacity_kg", "FLOAT"),
        ("service_region", "VARCHAR(255)"),
        ("rating", "FLOAT"),
    ],
    # Canonical produce identity + real inventory reservation on listings.
    "produce_listings": [
        ("produce_id", "VARCHAR(100) DEFAULT ''"),
        ("reserved_quantity_kg", "FLOAT DEFAULT 0"),
    ],
    # B2B partial-allocation bookkeeping (allocated / remaining derived field).
    "procurement_requests": [
        ("allocated_quantity_kg", "FLOAT DEFAULT 0"),
    ],
    # Partial B2B acceptance amount recorded per aggregation item.
    "aggregation_items": [
        ("accepted_quantity_kg", "FLOAT DEFAULT 0"),
    ],
    # Explicit logistics-provider assignment (nullable FK) on orders + shipments.
    "orders": [
        ("logistics_provider_id", "INTEGER REFERENCES users(id)"),
    ],
    "shipments": [
        ("logistics_provider_id", "INTEGER REFERENCES users(id)"),
    ],
}

# Columns on tables that carry a non-unique index in the model (created only when
# the index is missing, so existing databases get the same behaviour as fresh ones
# freshly created through create_all).
_INDEX_ADDITIONS: dict[str, list[tuple[str, str]]] = {
    "produce_listings": [
        ("ix_produce_listings_produce_id", "produce_id"),
    ],
}


def ensure_schema_upgrades(target_engine) -> None:
    """Add columns that postdate the initial create_all without a full Alembic setup."""
    from sqlalchemy import inspect, text

    inspector = inspect(target_engine)
    index_names = {i["name"] for t in inspector.get_table_names() for i in inspector.get_indexes(t)}
    with target_engine.begin() as conn:
        for table, columns in _LIGHTWEIGHT_ADDITIONS.items():
            if not inspector.has_table(table):
                continue
            existing = {c["name"] for c in inspector.get_columns(table)}
            for name, ddl in columns:
                if name not in existing:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}"))
                    logger = logging.getLogger(__name__)
                    logger.info("Schema upgrade: added %s.%s", table, name)
        for table, indexes in _INDEX_ADDITIONS.items():
            if not inspector.has_table(table):
                continue
            for idx, column in indexes:
                if idx not in index_names and column in {
                    c["name"] for c in inspector.get_columns(table)
                }:
                    conn.execute(text(f"CREATE INDEX {idx} ON {table} ({column})"))
                    logger = logging.getLogger(__name__)
                    logger.info("Schema upgrade: created index %s on %s", idx, table)
        if not settings.use_sqlite:
            for value in ("PROCESSING", "PICKUP"):
                try:
                    conn.execute(text(f"ALTER TYPE orderstatus ADD VALUE IF NOT EXISTS '{value}'"))
                except Exception:
                    pass
