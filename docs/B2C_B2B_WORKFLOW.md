# FARM FLOW — B2C & B2B End-to-End Workflow

## Overview
FARM FLOW (formerly KisanLink AI) provides a unified farm-to-market marketplace and procurement pipeline supporting both direct consumer sales (B2C) and large-scale bulk procurement (B2B). Both channels draw from a single authoritative inventory pool to guarantee physical stock integrity and eliminate overselling.

---

## 1. B2C Marketplace Flow

`
Farmer Listing
  (Declared: 1500 kg, Reserved: 0 kg, Available: 1500 kg)
       │
       ▼
Consumer Cart & Order (500 kg)
       │
       ▼
Atomic Database Row Lock (SELECT ... FOR UPDATE)
  - Verify available_quantity_kg >= 500 kg
  - Reserve: reserved_quantity_kg = 500 kg
  - Available stock becomes 1000 kg
       │
       ▼
Order Confirmation (PENDING -> CONFIRMED)
  - Order record created with computed price, logistics & platform fee
  - Farmer receives realtime notification
       │
       ▼
Order Processing & Fulfilment
       │
       ▼
Order Delivery (CONFIRMED -> DELIVERED)
`

### B2C Cancellation Rules
- Cancellation allowed prior to in-transit / delivery.
- On valid cancellation: eserved_quantity_kg is reduced by exactly the ordered quantity, returning stock to vailable_quantity_kg.
- Completed/delivered sales cannot be arbitrarily cancelled to release inventory without formal refund/return.

---

## 2. B2B Bulk Procurement & Aggregation Flow

`
B2B Buyer creates Procurement Request
  - Crop: Tomato
  - Grade: Grade A (strict match)
  - Quantity: 5000 kg
  - Destination: Karnataka Region
  - Delivery Deadline: +10 days
       │
       ▼
Canonical Produce & Grade Matching
  - Exact produce_id equality (Tomato matches only Tomato, never Potato/Onion)
  - Strict grade filtering (Grade A only accepted by Grade A listings)
       │
       ▼
Greedy Supply Aggregation (OR-Tools / Multi-Farmer Selection)
  - Selects only currently available, uncommitted inventory
  - Tracks: required (5000 kg), allocated (0 -> 5000 kg), remaining (5000 -> 0 kg)
  - Creates SupplyAggregation and AggregationItem invitations
       │
       ▼
Farmer Participation (Accept / Decline)
  - Farmer accepts: quantity atomically reserved from shared pool
  - Farmer declines: invitation marked declined; aggregation recalculates or cancels
       │
       ▼
Buyer Confirms Aggregation
  - Order created in CONFIRMED state
  - Status cascades to fulfilled
       │
       ▼
Logistics Provider Selection
  - System lists feasible logistics providers with capacity >= order quantity
  - Buyer explicitly selects provider
  - Provider assigned to order and subsequent shipments
       │
       ▼
Route Optimization & Shipment Scheduling
  - OR-Tools Vehicle Routing Problem (VRP) computes optimal multi-pickup route
  - Generates Shipment records referencing order, farmer pickup locations, destination, and provider
       │
       ▼
Logistics Execution
  - Provider logs in -> views assigned shipments
  - Transitions: ASSIGNED -> PICKED_UP -> IN_TRANSIT -> DELIVERED
       │
       ▼
Order Delivery
  - When ALL required shipments reach DELIVERED -> Order cascades to DELIVERED
`

---

## 3. B2C / B2B Inventory Isolation Guarantees
- A single physical stock quantity is tracked in ProduceListing.
- Formula:
  \text{Available Stock} = \text{Total Quantity} - \text{Reserved Quantity}
- If B2B commits 1000 kg of a 1500 kg listing, B2C can only purchase up to the remaining 500 kg.
- Database row-level locking (with_for_update) prevents concurrent race conditions and double allocation.
