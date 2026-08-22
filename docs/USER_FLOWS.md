# User Flows (Implemented)

## Farmer — decide & sell
1. Login → dashboard: farm summary, active listings, notifications.
2. **Market Opportunities** (`/dashboard/farmer/market-opportunities`):
   ranked markets for any listing (price, logistics, fees → net realization),
   confidence + data-freshness flags, ranking formula displayed.
3. **What-If Simulator** (same page): channel/quantity/price/logistics sliders;
   instant net preview matching server math exactly.
4. **Recommend** (`recommend`): sell-now vs hold window strategy with narrative.
5. **Prices** (`prices`): recent market price tables/trends.
6. **Opportunities** (`opportunities`): B2B aggregation invitations → accept/decline
   (plan re-prices live on decline).
7. **Voice** (`voice`): ask where/when to sell in EN/HI/KN.

## Consumer — buy direct
Browse listings → detail (farmer profile, grade) → cart → order (pickup/delivery)
→ order history; farmer notified at placement and delivery.

## B2B Buyer — bulk procurement
Create procurement request → aggregate supply (AI plan across farmers) →
collect accept/declines → confirm → Order → run OR-Tools route optimization
(shipments auto-assigned to logistics) → track to delivered.

## Logistics — fulfill
Assigned shipment list → per-stop transitions picked_up → in_transit → delivered
(state machine enforced); final delivery cascades order status + notifications.

## Admin — govern
Stats (users/orders/revenue), user management, ML/recommendation logs.

## Cross-cutting
- Notifications fan out on: aggregation invite/response, order placed/confirmed/
  in-transit/delivered; unread counts in nav.
- RBAC: every endpoint role-scoped; ownership checks on items/shipments/orders.
