'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api } from '@/lib/api';
import { useEffect, useState } from 'react';

export default function AggregatePage() {
  const [requests, setRequests] = useState<any[]>([]);
  const [request, setRequest] = useState<any>(null);
  const [aggregation, setAggregation] = useState<any>(null);
  const [order, setOrder] = useState<any>(null);
  const [providers, setProviders] = useState<any[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<number | null>(null);
  const [providerMsg, setProviderMsg] = useState('');
  const [route, setRoute] = useState<any>(null);
  const [loading, setLoading] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .procurements()
      .then((rs) => {
        setRequests(rs);
        const open = rs.find((r: any) => r.status === 'open');
        if (open) setRequest(open);
      })
      .catch(() => {});
  }, []);

  async function runAggregation() {
    const open = requests.find((r) => r.status === 'open') || request;
    if (!open) {
      setError('No open procurement request found');
      return;
    }
    setLoading('aggregate');
    setError('');
    try {
      const agg = await api.aggregate(open.id);
      setRequest(open);
      setAggregation(agg);
      setOrder(null);
      setRoute(null);
      setProviders([]);
      setSelectedProvider(null);
      setProviderMsg('');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading('');
    }
  }

  async function confirmOrder() {
    if (!aggregation) return;
    setLoading('confirm');
    setError('');
    try {
      const res = await api.confirmAggregation(aggregation.id);
      setOrder(res);
      const orderId = res.order_id;
      const required = Number(
        (request?.remaining_quantity_kg ?? request?.quantity_kg) || 0
      );
      const qty = required > 0 ? required : Number(aggregation.total_quantity_kg || 0);
      const provs = await api.providers(qty);
      setProviders(provs || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading('');
    }
  }

  async function chooseProvider(providerId: number) {
    if (!order) return;
    setLoading('provider');
    setError('');
    try {
      const res = await api.selectProvider(order.order_id, providerId);
      setSelectedProvider(providerId);
      setProviderMsg(res.message || 'Provider assigned');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading('');
    }
  }

  async function optimizeRoute() {
    if (!aggregation) return;
    setLoading('route');
    setError('');
    try {
      const r = await api.optimizeRoute(aggregation.id);
      setRoute(r);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading('');
    }
  }

  const statusColor: Record<string, string> = {
    pending: 'bg-amber-100 text-amber-800',
    accepted: 'bg-green-100 text-green-800',
    declined: 'bg-red-100 text-red-800',
  };

  return (
    <DashboardLayout>
      <h1 className="text-2xl font-bold">Supply Aggregation & Logistics</h1>
      <p className="text-gray-600 mt-1">
        Combine multiple farmers to fulfill a bulk requirement — farmers accept before the order is confirmed
      </p>

      <div className="mt-6 flex flex-wrap gap-3">
        <button className="btn-primary" onClick={runAggregation} disabled={loading !== ''}>
          {loading === 'aggregate' ? 'Building plan...' : '1 · Aggregate Supply'}
        </button>
        <button
          className="btn-primary disabled:opacity-40"
          onClick={confirmOrder}
          disabled={loading !== '' || !aggregation}
        >
          {loading === 'confirm' ? 'Confirming...' : '2 · Confirm Order'}
        </button>
        <button
          className="btn-secondary border border-kisan-600 text-kisan-700 rounded-lg px-4 py-2 disabled:opacity-40"
          onClick={optimizeRoute}
          disabled={loading !== '' || !order || !selectedProvider}
          title={!selectedProvider ? 'Select a logistics provider first' : ''}
        >
          {loading === 'route' ? 'Optimizing...' : '3 · Optimize Route & Schedule Pickups'}
        </button>
      </div>

      {error && <p className="mt-4 text-red-600 text-sm">{error}</p>}

      {(aggregation || order || route) && (
        <div className="mt-6 space-y-4">
          {order && (
            <div className="card bg-green-50 border-green-200">
              <h3 className="font-semibold">Order #{order.order_id} Confirmed</h3>
              <div className="mt-2 grid grid-cols-2 md:grid-cols-4 gap-4">
                <div><p className="text-sm text-gray-500">Quantity</p><p className="text-lg font-bold">{Number(order.quantity_kg).toLocaleString('en-IN')} kg</p></div>
                <div><p className="text-sm text-gray-500">Avg Price</p><p className="text-lg font-bold">₹{Number(order.price_per_kg).toFixed(2)}/kg</p></div>
                <div><p className="text-sm text-gray-500">Total</p><p className="text-lg font-bold">₹{Number(order.total_amount).toLocaleString('en-IN')}</p></div>
                <div><p className="text-sm text-gray-500">Status</p><p className="text-lg font-bold capitalize">{order.status}</p></div>
              </div>
              <p className="mt-2 text-sm text-gray-600">{order.message}</p>
            </div>
          )}

          {aggregation && (
            <div className="card bg-kisan-50">
              <h3 className="font-semibold">Aggregation Plan #{aggregation.id}</h3>
              <p className="mt-2 text-gray-700">{aggregation.explanation}</p>
              {request && (
                <div className="mt-4 grid md:grid-cols-3 gap-4">
                  <div>
                    <p className="text-sm text-gray-500">Required quantity</p>
                    <p className="text-xl font-bold">{Number(request.quantity_kg).toLocaleString('en-IN')} kg</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">Allocated (committed)</p>
                    <p className="text-xl font-bold text-green-700">
                      {Number(request.allocated_quantity_kg ?? 0).toLocaleString('en-IN')} kg
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">Remaining needed</p>
                    <p className="text-xl font-bold text-amber-700">
                      {Number(request.remaining_quantity_kg ?? request.quantity_kg ?? 0).toLocaleString('en-IN')} kg
                    </p>
                  </div>
                </div>
              )}
              <div className="mt-4 grid md:grid-cols-3 gap-4">
                <div><p className="text-sm text-gray-500">Total Quantity</p><p className="text-xl font-bold">{aggregation.total_quantity_kg} kg</p></div>
                <div><p className="text-sm text-gray-500">Avg Price</p><p className="text-xl font-bold">₹{aggregation.avg_price_per_kg}/kg</p></div>
                <div><p className="text-sm text-gray-500">Status</p><p className="text-xl font-bold capitalize">{aggregation.status}</p></div>
              </div>
              <div className="mt-4">
                <h4 className="font-medium mb-2">Farmers & Responses</h4>
                {aggregation.items?.map((item: any, i: number) => (
                  <div key={i} className="flex justify-between items-center py-2 border-b text-sm">
                    <span>{item.farmer_name} — {item.location}</span>
                    <span className="flex items-center gap-2">
                      {item.quantity_kg} kg @ ₹{item.price_per_kg}/kg
                      <span className={`badge ${statusColor[item.status] || 'bg-gray-100 text-gray-700'}`}>
                        {item.status}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {order && (
            <div className="card">
              <h3 className="font-semibold">Choose a logistics provider</h3>
              <p className="mt-1 text-sm text-gray-600">
                Select a feasible provider for order #{order.order_id} before optimizing pickups.
              </p>
              {providerMsg && <p className="mt-2 text-sm text-green-700">{providerMsg}</p>}
              <div className="mt-3 grid md:grid-cols-2 gap-3">
                {providers.length === 0 && !error && (
                  <p className="text-sm text-gray-500">Loading providers…</p>
                )}
                {providers.length === 0 && error && <p className="text-sm text-red-600">{error}</p>}
                {providers
                  .filter((p: any) => p.feasible)
                  .map((p: any) => (
                    <div key={p.id} className={`border rounded-lg p-3 ${selectedProvider === p.id ? 'border-green-500 bg-green-50' : 'border-gray-200'}`}>
                      <div className="flex justify-between items-center">
                        <p className="font-semibold">{p.name}</p>
                        <span className="badge bg-green-100 text-green-800">Feasible</span>
                      </div>
                      <p className="text-sm text-gray-600 mt-1">
                        {p.vehicle_type} · Capacity {Number(p.capacity_kg).toLocaleString('en-IN')} kg
                        {p.service_region ? ` · ${p.service_region}` : ''}
                        {p.rating ? ` · ★ ${p.rating}` : ''}
                      </p>
                      <button
                        className={`mt-2 text-sm px-3 py-1.5 rounded-lg ${selectedProvider === p.id ? 'bg-green-600 text-white' : 'bg-kisan-600 text-white'}`}
                        disabled={loading !== ''}
                        onClick={() => chooseProvider(p.id)}
                      >
                        {selectedProvider === p.id ? 'Selected ✓' : 'Select provider'}
                      </button>
                    </div>
                  ))}
                {providers.length > 0 && !providers.some((p: any) => p.feasible) && (
                  <p className="text-sm text-amber-700">
                    No feasible provider has the capacity for this order. Optimize route only after a provider is assigned.
                  </p>
                )}
              </div>
            </div>
          )}

          {route && (
            <div className="card">
              <h3 className="font-semibold">Optimized Pickup Route</h3>
              <p className="mt-2 text-gray-700">{route.explanation}</p>
              {route.warnings?.length > 0 && (
                <div className="mt-2 text-sm text-amber-800 bg-amber-50 border border-amber-300 rounded p-2">
                  {route.warnings.map((w: string, i: number) => <p key={i}>⚠ {w}</p>)}
                </div>
              )}
              <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-4">
                <div><p className="text-sm text-gray-500">Distance</p><p className="text-lg font-bold">{route.total_distance_km} km</p></div>
                <div><p className="text-sm text-gray-500">Cost</p><p className="text-lg font-bold">₹{Number(route.estimated_cost).toLocaleString('en-IN')}</p></div>
                <div><p className="text-sm text-gray-500">Vehicles</p><p className="text-lg font-bold">{route.vehicles_used ?? 1}</p></div>
                <div>
                  <p className="text-sm text-gray-500">Utilization</p>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2.5 bg-gray-200 rounded-full overflow-hidden">
                      <div className="h-full bg-kisan-600" style={{ width: `${Math.min(route.utilization_pct ?? 0, 100)}%` }} />
                    </div>
                    <span className="text-sm font-semibold">{(route.utilization_pct ?? 0).toFixed(0)}%</span>
                  </div>
                </div>
              </div>
              <ol className="mt-4 list-decimal list-inside space-y-1">
                {route.ordered_stops?.map((s: any, i: number) => (
                  <li key={i} className="text-sm">
                    <span className="capitalize">{s.type}</span>: {s.name}
                    {s.quantity_kg ? ` (${s.quantity_kg} kg)` : ''}
                    {s.vehicle_id ? ` — Vehicle ${s.vehicle_id}` : ''}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
