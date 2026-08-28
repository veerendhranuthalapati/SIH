# FARM FLOW — Inventory State Machine & Transaction Integrity

## 1. Inventory Lifecycle

`
[ AVAILABLE ]
      │
      │  reserve_listing() (B2C Order / B2B Accept)
      ▼
[ RESERVED / COMMITTED ]
      │                   │
      │ delivery          │ cancellation (release_listing)
      ▼                   ▼
  [ SOLD ]           [ AVAILABLE ]
`

## 2. Quantity Bookkeeping Invariants

1. **Non-Negative Stock**:
   \text{reserved\_quantity\_kg} \ge 0
   \text{available\_quantity\_kg} = \text{quantity\_kg} - \text{reserved\_quantity\_kg} \ge 0

2. **Atomic Reservation**:
   Every reservation runs inside a database transaction with row-level locking:
   `python
   locked = db.query(ProduceListing).with_for_update().filter(ProduceListing.id == listing_id).first()
   if locked.available_quantity_kg < amount_kg:
       raise ValueError(Insufficient available stock)
   locked.reserved_quantity_kg += amount_kg
   if locked.reserved_quantity_kg >= locked.quantity_kg:
       locked.is_available = False
   `

3. **Shared Inventory Pool (B2C & B2B Isolation)**:
   B2C orders and accepted B2B aggregation items draw from the exact same listing row.
   Neither channel can commit inventory reserved by the other.

4. **Cancellation and Double-Release Protection**:
   - Order / Aggregation cancellation releases only the quantity actually reserved.
   - Idempotency guards prevent double cancellation or negative reservations.
   - Once an order or shipment is marked DELIVERED, cancellation is disallowed.

## 3. Order Status State Machine

`
PENDING
  ├──> CONFIRMED ──> PROCESSING ──> PICKUP / PICKUP_SCHEDULED ──> IN_TRANSIT ──> DELIVERED
  └──> CANCELLED
`

## 4. Shipment Status State Machine

`
ASSIGNED ──> PICKED_UP ──> IN_TRANSIT ──> DELIVERED
`
- Invalid status jumps (e.g. ASSIGNED -> DELIVERED) are strictly rejected with HTTP 409.
- Order is marked DELIVERED if and only if **all** associated shipments are DELIVERED.
