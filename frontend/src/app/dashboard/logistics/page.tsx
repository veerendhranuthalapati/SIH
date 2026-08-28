'use client';

import DashboardLayout from '@/components/DashboardLayout';
import RouteMap, { MapStop } from '@/components/RouteMap';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useCallback, useEffect, useMemo, useState } from 'react';

interface RoutePayload {
  routes?: {
    vehicle_id: number;
    ordered_stops: MapStop[];
    load_kg: number;
    capacity_kg: number;
    distance_km: number;
    cost: number;
    utilization_pct: number;
    estimated_duration_hours: number;
    estimated_delivery_time: string | null;
    deadline_met: boolean | null;
  }[];
  vehicles_used?: number;
  utilization_pct?: number;
  total_distance_km?: number;
  estimated_cost?: number;
  warnings?: string[];
}

const NEXT_STATUS: Record<string, { next: string; labelKey: string }> = {
  assigned: { next: 'picked_up', labelKey: 'markPickedUp' },
  picked_up: { next: 'in_transit', labelKey: 'markInTransit' },
  in_transit: { next: 'delivered', labelKey: 'markDelivered' },
};

function parseRoute(routeJson: any): { payload: RoutePayload | null; flatStops: MapStop[] } {
  if (!routeJson) return { payload: null, flatStops: [] };
  if (Array.isArray(routeJson)) return { payload: null, flatStops: routeJson as MapStop[] };
  const payload = routeJson as RoutePayload;
  const stops = (payload.routes ?? []).flatMap((r) => r.ordered_stops);
  return { payload, flatStops: stops };
}

function UtilizationBar({ pct }: { pct: number }) {
  const color = pct > 90 ? 'bg-green-600' : pct > 60 ? 'bg-kisan-600' : 'bg-amber-500';
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-2.5 bg-gray-200 rounded-full overflow-hidden">
        <div className={`h-full ${color}`} style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
      <span className="text-sm font-semibold w-12 text-right">{pct.toFixed(0)}%</span>
    </div>
  );
}

export default function LogisticsDashboard() {
  const { t } = useI18n();
  const [shipments, setShipments] = useState<any[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');

  const statusLabel = (raw: string) =>
    (({
      pending: t('pending'),
      accepted: t('accepted'),
      assigned: t('assigned'),
      picked_up: t('pickedUp'),
      in_transit: t('inTransit'),
      delivered: t('delivered'),
      confirmed: t('confirmed'),
    } as Record<string, string>)[raw] ?? raw);

  const load = useCallback(() => {
    api.myShipments().then(setShipments).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function advance(s: any) {
    const step = NEXT_STATUS[s.status];
    if (!step) return;
    setBusyId(s.id);
    setError('');
    try {
      await api.updateShipmentStatus(s.id, step.next);
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  }

  const jobs = useMemo(() => {
    const byOrder = new Map<number, any[]>();
    for (const s of shipments) {
      if (!byOrder.has(s.order_id)) byOrder.set(s.order_id, []);
      byOrder.get(s.order_id)!.push(s);
    }
    return [...byOrder.entries()].map(([orderId, group]) => {
      const { payload, flatStops } = parseRoute(group[0]?.route);
      return { orderId, shipments: group, payload, stops: flatStops };
    });
  }, [shipments]);

  const activeJob = selected === null ? jobs[0] : jobs.find((j) => j.orderId === selected);

  return (
    <DashboardLayout>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t('logisticsDashboard')}</h1>
          <p className="text-gray-600 mt-1">{t('logisticsSubtitle')}</p>
        </div>
        {jobs.length > 1 && (
          <select
            className="input max-w-xs"
            value={activeJob?.orderId ?? ''}
            onChange={(e) => setSelected(Number(e.target.value))}
          >
            {jobs.map((j) => (
              <option key={j.orderId} value={j.orderId}>{t('orderPrefix2')} #{j.orderId}</option>
            ))}
          </select>
        )}
      </div>

      {error && <p className="mt-4 text-red-600 text-sm">{error}</p>}

      {!activeJob && !error && (
        <div className="card text-gray-500 mt-6">
          {t('noShipments')}
        </div>
      )}

      {activeJob && (
        <div className="mt-6 space-y-4">
          {activeJob.payload?.warnings?.map((w, i) => (
            <div key={i} className="card bg-amber-50 border-amber-300 text-amber-900 text-sm">⚠ {w}</div>
          ))}

          <div className="grid lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 card">
              <h3 className="font-semibold mb-3">{t('routeMap')} — {t('orderPrefix2')} #{activeJob.orderId}</h3>
              <RouteMap stops={activeJob.stops} />
              <div className="mt-3 flex flex-wrap gap-2">
                {(activeJob.payload?.routes ?? []).map((r) => (
                  <span key={r.vehicle_id} className="badge bg-blue-100 text-blue-800">
                    {t('vehicleId2')} {r.vehicle_id}: {r.ordered_stops.filter((s) => s.type === 'pickup').map((s) => `#${s.sequence} ${s.name}`).join(' → ') || t('direct')}
                  </span>
                ))}
                {!activeJob.payload && activeJob.stops.length > 0 && (
                  <span className="badge bg-gray-100 text-gray-700">
                    {activeJob.stops.map((s) => s.name).join(' → ')}
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-4">
              <div className="card grid grid-cols-2 gap-4">
                <div><p className="text-sm text-gray-500">{t('totalDistance')}</p><p className="text-xl font-bold">{activeJob.payload?.total_distance_km ?? activeJob.shipments[0]?.distance_km?.toFixed(1)} km</p></div>
                <div><p className="text-sm text-gray-500">{t('logisticsCost')}</p><p className="text-xl font-bold">₹{(activeJob.payload?.estimated_cost ?? activeJob.shipments[0]?.estimated_cost ?? 0).toLocaleString('en-IN')}</p></div>
                <div><p className="text-sm text-gray-500">{t('vehiclesUsed')}</p><p className="text-xl font-bold">{activeJob.payload?.vehicles_used ?? 1}</p></div>
                <div>
                  <p className="text-sm text-gray-500">{t('fleetUtilization')}</p>
                  <UtilizationBar pct={activeJob.payload?.utilization_pct ?? 0} />
                </div>
              </div>

              {(activeJob.payload?.routes ?? []).map((r) => (
                <div key={r.vehicle_id} className="card">
                  <div className="flex justify-between items-center">
                    <h4 className="font-semibold">{t('vehicleId2')} {r.vehicle_id}</h4>
                    {r.deadline_met === false ? (
                      <span className="badge bg-red-100 text-red-800">{t('deadlineMissed')}</span>
                    ) : r.deadline_met === true ? (
                      <span className="badge bg-green-100 text-green-800">{t('deadlineMet')}</span>
                    ) : null}
                  </div>
                  <dl className="mt-2 text-sm space-y-1 text-gray-700">
                    <div className="flex justify-between"><dt>{t('load')}</dt><dd>{r.load_kg.toLocaleString('en-IN')} / {r.capacity_kg.toLocaleString('en-IN')} kg</dd></div>
                    <UtilizationBar pct={r.utilization_pct} />
                    <div className="flex justify-between"><dt>{t('routeDistance')}</dt><dd>{r.distance_km} km</dd></div>
                    <div className="flex justify-between"><dt>{t('routeCost')}</dt><dd>₹{r.cost.toLocaleString('en-IN')}</dd></div>
                    <div className="flex justify-between"><dt>{t('estDelivery')}</dt><dd>{r.estimated_delivery_time ? new Date(r.estimated_delivery_time).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}</dd></div>
                  </dl>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <h3 className="font-semibold mb-3">{t('pickupSchedule')} ({activeJob.shipments.length} {t('stops')})</h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b">
                  <th className="py-2">{t('seq')}</th><th>{t('pickupPoint')}</th><th>{t('status')}</th><th className="text-right">{t('routeDistance')}</th><th className="text-right">{t('action')}</th>
                </tr>
              </thead>
              <tbody>
                {activeJob.shipments.sort((a, b) => a.id - b.id).map((s) => {
                  const stop = activeJob.stops.find(
                    (st) => st.type === 'pickup' && st.name === s.pickup_location_name
                  );
                  const step = NEXT_STATUS[s.status];
                  return (
                    <tr key={s.id} className="border-b last:border-0">
                      <td className="py-2 font-semibold">{stop?.sequence ?? s.sequence_order ?? '—'}</td>
                      <td>{s.pickup_location_name}</td>
                      <td><span className="badge bg-blue-100 text-blue-800 capitalize">{statusLabel(String(s.status).replace('_', ' '))}</span></td>
                      <td className="text-right">{s.distance_km?.toFixed?.(1)} km</td>
                      <td className="text-right">
                        {step ? (
                          <button
                            className="btn-primary text-xs py-1 px-2"
                            disabled={busyId === s.id}
                            onClick={() => advance(s)}
                          >
                            {busyId === s.id ? '...' : t(step.labelKey)}
                          </button>
                        ) : (
                          <span className="text-green-700 font-medium">{t('done')}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
