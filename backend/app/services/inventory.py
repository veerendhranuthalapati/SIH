"""Inventory reservation + release for produce listings.

KISANLINK enforces that a listing can never be over-committed. A listing has:

  quantity_kg            : total declared stock (farmer-owned)
  reserved_quantity_kg   : kg already committed to accepted B2B items or
                           placed (non-cancelled) B2C orders
  available_quantity_kg  = quantity_kg - reserved_quantity_kg

Both B2C orders and accepted B2B aggregation items draw from the SAME
available pool, so B2C and B2B can never double-sell the same kg.
"""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.models import ProduceListing


def reserve_listing(db: Session, listing: ProduceListing, amount_kg: float) -> ProduceListing:
    """Atomically move `amount_kg` from available to reserved.

    Raises ValueError if there is not enough available stock. On success the
    caller is expected to commit; on failure the transaction should roll back.
    """
    if amount_kg <= 0:
        raise ValueError("reservation amount must be positive")
    # Re-read to guard against stale in-session state / concurrent writers.
    locked = (
        db.query(ProduceListing)
        .with_for_update()
        .filter(ProduceListing.id == listing.id)
        .first()
    )
    if locked is None:
        raise ValueError("listing no longer exists")
    if locked.available_quantity_kg < amount_kg:
        raise ValueError(
            f"insufficient available stock: need {amount_kg:g}kg, "
            f"have {locked.available_quantity_kg:g}kg"
        )
    locked.reserved_quantity_kg = (locked.reserved_quantity_kg or 0.0) + amount_kg
    if locked.reserved_quantity_kg >= locked.quantity_kg:
        locked.is_available = False
    locked.crop_name = locked.crop_name  # no-op keep flake quiet
    return locked


def release_listing(db: Session, listing: ProduceListing, amount_kg: float) -> ProduceListing:
    """Return `amount_kg` from reserved back to available (cancellation path)."""
    if amount_kg <= 0:
        return listing
    locked = (
        db.query(ProduceListing)
        .with_for_update()
        .filter(ProduceListing.id == listing.id)
        .first()
    )
    if locked is None:
        return listing
    locked.reserved_quantity_kg = max(
        0.0, (locked.reserved_quantity_kg or 0.0) - amount_kg
    )
    if locked.reserved_quantity_kg < locked.quantity_kg:
        locked.is_available = True
    return locked
