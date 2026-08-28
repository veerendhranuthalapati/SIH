# FARM FLOW — Logistics Provider Selection & Fulfilment Architecture

## 1. Explicit Provider Assignment vs Silent Auto-Assignment

Previously in early prototypes, the system could arbitrarily assign the first logistics provider in the database. In FARM FLOW:

1. **No Silent Auto-Assignment**:
   When an order is created or route is calculated, shipments remain unassigned (logistics_provider_id = NULL) until a provider is explicitly chosen or claimed.

2. **Provider Discovery & Capacity Filtering**:
   - GET /api/procurement/providers?quantity_kg={N} lists all registered logistics operators.
   - Each provider reports:
     - 
ame: Provider / Fleet company name
     - ehicle_type: e.g. Medium Truck, Eicher 14ft, Tata Ace
     - capacity_kg: Total vehicle capacity
     - service_region: e.g. Karnataka Region, Telangana Corridor
     - ating: Operational reliability rating (e.g. 4.8 / 5.0)
     - easible: Boolean flag indicating if capacity_kg >= quantity_kg
   - If no provider has sufficient capacity, fulfilment is prevented with a clear message.

3. **Persistent Provider Selection**:
   - POST /api/procurement/orders/{order_id}/provider
   - Validates that the provider is active, exists, and has sufficient capacity.
   - Sets order.logistics_provider_id = provider.id and updates all linked shipments.

4. **OR-Tools Route Optimization**:
   - Google OR-Tools solves the multi-stop pickup and delivery Vehicle Routing Problem (VRP).
   - Generates deterministic pickup sequence, distance, time, and vehicle load utilization metrics.

5. **Provider Execution**:
   - Logistics operators view their assigned shipments at GET /api/shipments/mine.
   - Update shipment states: ASSIGNED -> PICKED_UP -> IN_TRANSIT -> DELIVERED.
   - Real-time notifications keep buyers and farmers informed of progress.
