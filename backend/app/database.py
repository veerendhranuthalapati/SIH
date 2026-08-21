import logging
from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings

logger = logging.getLogger(__name__)

connect_args = {"check_same_thread": False} if settings.use_sqlite else {}
engine = create_engine(
    settings.sqlalchemy_database_url,
    connect_args=connect_args,
    pool_pre_ping=True,
)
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
}


def ensure_schema_upgrades(target_engine) -> None:
    """Add columns that postdate the initial create_all without a full Alembic setup."""
    from sqlalchemy import inspect, text

    inspector = inspect(target_engine)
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
        if not settings.use_sqlite:
            for value in ("PROCESSING", "PICKUP"):
                try:
                    conn.execute(text(f"ALTER TYPE orderstatus ADD VALUE IF NOT EXISTS '{value}'"))
                except Exception:
                    pass
