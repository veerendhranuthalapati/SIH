"""AI module: Logistics route optimization using OR-Tools.

Route planning for the MVP. This is NOT live GPS tracking: all ETAs are
deterministic estimates from distance, average speed and service time.
"""

import math
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from ortools.constraint_solver import pywrapcp, routing_enums_pb2

from app.ai.buyer_matching import haversine_km

AVG_SPEED_KMPH = 40.0
SERVICE_MINUTES_PER_STOP = 20
COST_PER_KM = 15.0
COST_PER_KG = 0.1


@dataclass
class PickupLocation:
    id: int
    name: str
    latitude: float | None
    longitude: float | None
    quantity_kg: float


@dataclass
class VehicleRoute:
    vehicle_id: int
    ordered_stops: list[dict]
    load_kg: float
    capacity_kg: float
    distance_km: float
    cost: float
    utilization_pct: float
    estimated_duration_hours: float
    estimated_delivery_time: str | None = None
    deadline_met: bool | None = None


@dataclass
class RoutePlan:
    routes: list[VehicleRoute] = field(default_factory=list)
    vehicles_used: int = 0
    total_load_kg: float = 0.0
    fleet_capacity_kg: float = 0.0
    utilization_pct: float = 0.0
    total_distance_km: float = 0.0
    estimated_cost: float = 0.0
    ordered_stops: list[dict] = field(default_factory=list)  # flattened, backward compatible
    explanation: str = ""
    warnings: list[str] = field(default_factory=list)


def _validate(depot, pickups, destination, vehicle_capacity_kg):
    if vehicle_capacity_kg <= 0:
        raise ValueError("Vehicle capacity must be positive.")
    missing = [
        p.name for p in pickups
        if p.latitude is None or p.longitude is None
    ]
    if missing:
        raise ValueError(f"Missing coordinates for pickup location(s): {', '.join(missing)}")
    oversized = [p.name for p in pickups if p.quantity_kg > vehicle_capacity_kg]
    if oversized:
        raise ValueError(
            f"Quantity at {', '.join(oversized)} exceeds single-vehicle capacity "
            f"({int(vehicle_capacity_kg)} kg). Increase vehicle capacity or split the pickup."
        )


def _distance_matrix(locations: list[tuple[float, float]]) -> list[list[int]]:
    n = len(locations)
    matrix = [[0] * n for _ in range(n)]
    for i in range(n):
        for j in range(n):
            if i != j:
                km = haversine_km(locations[i][0], locations[i][1], locations[j][0], locations[j][1])
                matrix[i][j] = int(km * 1000)
    return matrix


def _solve_vrp(coords, dist_matrix, demands, capacities, depot_index, dest_index):
    """Solve multi-vehicle VRP; returns list of node sequences (per vehicle)."""
    num_locations = len(coords)
    num_vehicles = len(capacities)
    manager = pywrapcp.RoutingIndexManager(
        num_locations, num_vehicles,
        [depot_index] * num_vehicles, [dest_index] * num_vehicles,
    )
    routing = pywrapcp.RoutingModel(manager)

    def distance_callback(from_index, to_index):
        from_node = manager.IndexToNode(from_index)
        to_node = manager.IndexToNode(to_index)
        return dist_matrix[from_node][to_node]

    transit_callback_index = routing.RegisterTransitCallback(distance_callback)
    routing.SetArcCostEvaluatorOfAllVehicles(transit_callback_index)

    def demand_callback(from_index):
        return demands[manager.IndexToNode(from_index)]

    demand_callback_index = routing.RegisterUnaryTransitCallback(demand_callback)
    routing.AddDimensionWithVehicleCapacity(
        demand_callback_index, 0, [int(c) for c in capacities], True, "Capacity",
    )

    # Strong penalty so dropping a pickup is a last resort.
    drop_penalty = 10_000_000
    for node in range(1, num_locations - 1):
        routing.AddDisjunction([manager.NodeToIndex(node)], drop_penalty)

    search_parameters = pywrapcp.DefaultRoutingSearchParameters()
    search_parameters.first_solution_strategy = (
        routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
    )
    search_parameters.local_search_metaheuristic = (
        routing_enums_pb2.LocalSearchMetaheuristic.GUIDED_LOCAL_SEARCH
    )
    search_parameters.time_limit.FromSeconds(5)

    solution = routing.SolveWithParameters(search_parameters)
    if not solution:
        return None

    sequences: list[list[int]] = []
    served: set[int] = set()
    for v in range(num_vehicles):
        index = routing.Start(v)
        seq: list[int] = []
        while not routing.IsEnd(index):
            node = manager.IndexToNode(index)
            if node not in (depot_index, dest_index):
                seq.append(node)
                served.add(node)
            index = solution.Value(routing.NextVar(index))
        sequences.append(seq)
    if len(served) == num_locations - 2:
        return sequences
    return None


def _nearest_neighbor_fallback(pickups, coords, dist_matrix, depot_index, dest_index, capacities):
    """Deterministic greedy assignment when OR-Tools fails."""
    remaining = sorted(range(len(pickups)), key=lambda i: -pickups[i].quantity_kg)
    loads = [0.0] * len(capacities)
    sequences: list[list[int]] = [[] for _ in capacities]
    for idx in remaining:
        qty = pickups[idx].quantity_kg
        best_v, best_cost = None, None
        for v, cap in enumerate(capacities):
            if loads[v] + qty > cap + 1e-9:
                continue
            last_node = sequences[v][-1] if sequences[v] else depot_index
            cost = dist_matrix[last_node][idx + 1]
            if best_cost is None or cost < best_cost:
                best_v, best_cost = v, cost
        if best_v is None:
            raise ValueError("No feasible vehicle assignment; increase fleet capacity.")
        loads[best_v] += qty
        sequences[best_v].append(idx + 1)
    return sequences


def optimize_pickup_route(
    depot: tuple[float, float, str],
    pickups: list[PickupLocation],
    destination: tuple[float, float, str],
    vehicle_capacity_kg: float = 5000,
    departure_time: datetime | None = None,
    delivery_deadline: datetime | None = None,
    avg_speed_kmph: float = AVG_SPEED_KMPH,
    service_minutes_per_stop: int = SERVICE_MINUTES_PER_STOP,
) -> RoutePlan:
    """
    Plan pickup route(s) from depot through farms to destination.

    Multi-vehicle: when total quantity exceeds one vehicle's capacity the plan
    splits across ceil(total/capacity) vehicles. All times are estimates only.
    """
    _validate(depot, pickups, destination, vehicle_capacity_kg)

    departure_time = departure_time or datetime.utcnow()

    total_qty = sum(p.quantity_kg for p in pickups)

    if not pickups:
        dist = haversine_km(depot[0], depot[1], destination[0], destination[1])
        duration_h = dist / avg_speed_kmph
        eta = departure_time + timedelta(hours=duration_h)
        deadline_met = None if delivery_deadline is None else eta <= delivery_deadline
        warnings = [] if deadline_met in (None, True) else ["Direct route misses the delivery deadline."]
        stop = {"type": "depot", "name": depot[2], "sequence": 0}
        dest_stop = {
            "type": "destination", "name": destination[2], "sequence": 1,
            "latitude": destination[0], "longitude": destination[1],
            "eta": eta.isoformat(),
        }
        route = VehicleRoute(
            vehicle_id=1, ordered_stops=[stop, dest_stop], load_kg=0.0,
            capacity_kg=vehicle_capacity_kg, distance_km=round(dist, 1),
            cost=round(dist * COST_PER_KM, 2), utilization_pct=0.0,
            estimated_duration_hours=round(duration_h, 2),
            estimated_delivery_time=eta.isoformat(), deadline_met=deadline_met,
        )
        return RoutePlan(
            routes=[route], vehicles_used=1, total_load_kg=0.0,
            fleet_capacity_kg=vehicle_capacity_kg, utilization_pct=0.0,
            total_distance_km=round(dist, 1), estimated_cost=route.cost,
            ordered_stops=[stop, dest_stop],
            explanation="No pickups required; direct route to destination.",
            warnings=warnings,
        )

    # Nodes: 0=depot, 1..n=pickups, n+1=destination
    coords = [(float(depot[0]), float(depot[1]))]
    for p in pickups:
        coords.append((float(p.latitude), float(p.longitude)))
    coords.append((float(destination[0]), float(destination[1])))

    dist_matrix = _distance_matrix(coords)
    depot_index, dest_index = 0, len(coords) - 1
    demands = [0] + [int(p.quantity_kg) for p in pickups] + [0]

    min_vehicles = max(1, math.ceil(total_qty / vehicle_capacity_kg))
    max_vehicles = min(len(pickups), min_vehicles + 2)
    sequences = None
    for n_veh in range(min_vehicles, max_vehicles + 1):
        capacities = [vehicle_capacity_kg] * n_veh
        sequences = _solve_vrp(coords, dist_matrix, demands, capacities, depot_index, dest_index)
        if sequences:
            break
    if not sequences:
        capacities = [vehicle_capacity_kg] * min_vehicles
        sequences = _nearest_neighbor_fallback(
            pickups, coords, dist_matrix, depot_index, dest_index, capacities,
        )

    routes: list[VehicleRoute] = []
    warnings: list[str] = []
    flat_stops: list[dict] = [{"type": "depot", "name": depot[2], "sequence": 0}]
    total_distance_m = 0
    total_cost = 0.0
    global_seq = 1

    for v, node_seq in enumerate(sequences, start=1):
        stops: list[dict] = [{
            "type": "depot", "name": depot[2], "sequence": 0,
            "latitude": depot[0], "longitude": depot[1],
        }]
        prev_node = depot_index
        clock = departure_time
        load = sum(pickups[n - 1].quantity_kg for n in node_seq)
        route_distance_m = 0

        for order, node in enumerate(node_seq, start=1):
            p = pickups[node - 1]
            leg_km = dist_matrix[prev_node][node] / 1000
            route_distance_m += dist_matrix[prev_node][node]
            clock += timedelta(hours=leg_km / avg_speed_kmph)
            arrival = clock
            clock += timedelta(minutes=service_minutes_per_stop)
            stops.append({
                "type": "pickup", "id": p.id, "name": p.name,
                "quantity_kg": p.quantity_kg, "sequence": order,
                "latitude": p.latitude, "longitude": p.longitude,
                "eta": arrival.isoformat(),
            })
            flat_stops.append({
                "type": "pickup", "id": p.id, "name": p.name,
                "quantity_kg": p.quantity_kg, "sequence": global_seq,
                "vehicle_id": v, "latitude": p.latitude, "longitude": p.longitude,
            })
            global_seq += 1
            prev_node = node

        leg_km = dist_matrix[prev_node][dest_index] / 1000
        route_distance_m += dist_matrix[prev_node][dest_index]
        clock += timedelta(hours=leg_km / avg_speed_kmph)
        eta = clock
        stops.append({
            "type": "destination", "name": destination[2], "sequence": len(node_seq) + 1,
            "latitude": destination[0], "longitude": destination[1],
            "eta": eta.isoformat(),
        })
        flat_stops.append({
            "type": "destination", "name": destination[2], "sequence": global_seq,
            "vehicle_id": v, "latitude": destination[0], "longitude": destination[1],
        })
        global_seq += 1

        route_km = route_distance_m / 1000
        route_cost = route_km * COST_PER_KM + load * COST_PER_KG
        duration_h = (eta - departure_time).total_seconds() / 3600
        deadline_met = None if delivery_deadline is None else eta <= delivery_deadline
        if deadline_met is False:
            warnings.append(
                f"Vehicle {v} arrives {eta.strftime('%d %b %H:%M')} — after the "
                f"{delivery_deadline.strftime('%d %b %H:%M')} deadline."
            )

        routes.append(VehicleRoute(
            vehicle_id=v, ordered_stops=stops, load_kg=round(load, 1),
            capacity_kg=vehicle_capacity_kg, distance_km=round(route_km, 1),
            cost=round(route_cost, 2),
            utilization_pct=round(load / vehicle_capacity_kg * 100, 1),
            estimated_duration_hours=round(duration_h, 2),
            estimated_delivery_time=eta.isoformat(), deadline_met=deadline_met,
        ))
        total_distance_m += route_distance_m
        total_cost += route_cost

    total_km = total_distance_m / 1000
    names = "; ".join(
        f"V{r.vehicle_id}: {' → '.join(s['name'] for s in r.ordered_stops)}"
        for r in routes
    )
    util = round(total_qty / (len(routes) * vehicle_capacity_kg) * 100, 1)
    explanation = (
        f"{len(routes)} vehicle(s) planned. {names}. "
        f"Total distance {total_km:.1f} km, estimated cost ₹{total_cost:.2f}, "
        f"fleet utilization {util:.0f}%. Estimates only — no live tracking."
    )

    return RoutePlan(
        routes=routes, vehicles_used=len(routes), total_load_kg=round(total_qty, 1),
        fleet_capacity_kg=round(len(routes) * vehicle_capacity_kg, 1),
        utilization_pct=util, total_distance_km=round(total_km, 1),
        estimated_cost=round(total_cost, 2), ordered_stops=flat_stops,
        explanation=explanation, warnings=warnings,
    )
