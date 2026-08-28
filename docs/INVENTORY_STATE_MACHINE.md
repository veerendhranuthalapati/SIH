# KISANLINK Inventory State Machine

## Single shared pool

A `produce_listings` row carries:

| field                  | meaning                                             |
|------------------------|-----------------------------------------------------|
| `quantity_kg`          | Total declared stock by the farmer (never auto-decreased) |
| `reserved_quantity_kg` | kg committed to a placed B2C order **or** an accepted B2B aggregation item |
| `available_quantity_kg`| Computed = `quantity_kg - reserved_quantity_kg`      |
| `is_available`         | False once fully reserved (or farmer marks unavailable) |

Both the **B2C** channel (`POST /api/orders/`) and the **B2B** channel
(`POST /api/procurement/aggregations/.../accept`) draw from the *same*
`available_quantity_kg` pool. This guarantees a kg can never be double-sold
across channels.

## Flow

```
[create B2C order]            reserve_listing(qty)  -> reserved += qty
                              if reserved >= total -> is_available = false

[B2B aggregation invites]     only listings with available > 0 are aggregated
[B2B farmer accepts item]     reserve_listing(item.qty) -> reserved += qty

[order -> cancelled]          B2C: release_listing(order.quantity_kg)
                              B2B: release_listing(accepted item quantities)
```

## Guards

- **Over-reservation**: `reserve_listing` raises if `available < amount`. The
  API returns `409` and rolls the whole transaction back (no partial commit).
- **Listing shrink**: a farmer cannot reduce `quantity_kg` below current
  `reserved_quantity_kg` (`PATCH /api/farmers/listings/{id}` returns 400).
- **Cancellation release**: only inventory actually committed is released;
  idempotent (clamped at 0).
- **Concurrency**: `reserve_listing` / `release_listing` re-read with
  `with_for_update` so a stale ORM object cannot corrupt the counter. On
  SQLite the FOR UPDATE is a no-op but writes are serialized by the write lock.

## State transitions

Listing-level availability is a function of total vs reserved, maintained by
`app/services/inventory.py`. Order-level status transitions were already
governed by `ORDER_STATUS_FLOW`; cancellation is the only transition that
touches inventory.

Files: `backend/app/services/inventory.py`, `backend/app/api/orders.py`,
`backend/app/api/procurement.py`, `backend/app/models/__init__.py`.
