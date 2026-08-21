'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api } from '@/lib/api';
import { useCallback, useEffect, useState } from 'react';

function InvitationCard({ plan, onChanged }: { plan: any; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function respond(itemId: number, action: 'accept' | 'decline') {
    setBusy(true);
    setMsg('');
    try {
      const fn = action === 'accept' ? api.acceptAggregationItem : api.declineAggregationItem;
      const res = await fn(plan.aggregation_id, itemId);
      setMsg(
        action === 'accept'
          ? `Accepted — plan is now "${res.aggregation_status}"`
          : `Declined — plan now covers ${res.total_quantity_kg} kg`
      );
      onChanged();
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }

  const statusColor: Record<string, string> = {
    pending: 'bg-amber-100 text-amber-800',
    accepted: 'bg-green-100 text-green-800',
    declined: 'bg-red-100 text-red-800',
  };

  return (
    <div className="card border-l-4 border-l-kisan-600">
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <p className="font-semibold text-lg">
            Bulk order invitation — {plan.crop_name}
          </p>
          <p className="text-sm text-gray-500">
            Deliver to {plan.target_region} by{' '}
            {new Date(plan.delivery_deadline).toLocaleDateString('en-IN')} · plan status:{' '}
            <span className="capitalize font-medium">{plan.aggregation_status}</span>
          </p>
        </div>
        <div className="text-right">
          <p className="text-xl font-bold text-kisan-700">
            ₹{plan.my_earnings.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </p>
          <p className="text-xs text-gray-500">your share ({plan.my_total_kg} kg)</p>
        </div>
      </div>

      <div className="mt-3 space-y-2">
        {plan.items.map((item: any) => (
          <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 bg-gray-50 rounded-lg p-3">
            <div className="text-sm">
              <span className="font-medium">{item.quantity_kg} kg</span> @ ₹{item.price_per_kg}/kg
              {item.location && <span className="text-gray-500"> · {item.location}</span>}
            </div>
            <div className="flex items-center gap-2">
              <span className={`badge ${statusColor[item.status] || 'bg-gray-100 text-gray-700'}`}>
                {item.status}
              </span>
              {item.status === 'pending' && (
                <>
                  <button
                    className="btn-primary text-sm py-1.5 px-3"
                    disabled={busy}
                    onClick={() => respond(item.id, 'accept')}
                  >
                    Accept
                  </button>
                  <button
                    className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 hover:bg-gray-100"
                    disabled={busy}
                    onClick={() => respond(item.id, 'decline')}
                  >
                    Decline
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
      {msg && <p className="mt-2 text-sm text-gray-700">{msg}</p>}
    </div>
  );
}

export default function OpportunitiesPage() {
  const [opps, setOpps] = useState<any[]>([]);
  const [invites, setInvites] = useState<any[]>([]);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api.opportunities().then(setOpps).catch((e) => setError(e.message));
    api.myAggregations().then(setInvites).catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <DashboardLayout>
      <h1 className="text-2xl font-bold">B2B Procurement Opportunities</h1>
      <p className="text-gray-600 mt-1">Open buyer requirements ranked by match with your listings</p>

      {error && <p className="mt-4 text-red-600 text-sm">{error}</p>}

      {invites.length > 0 && (
        <div className="mt-6">
          <h2 className="font-semibold text-lg mb-2">Bulk Order Invitations</h2>
          <p className="text-sm text-gray-500 mb-3">
            Buyers combined your produce into a bulk order. Accept to confirm your participation.
          </p>
          <div className="space-y-4">
            {invites.map((p) => (
              <InvitationCard key={p.aggregation_id} plan={p} onChanged={load} />
            ))}
          </div>
        </div>
      )}

      <div className="mt-8 space-y-4">
        <h2 className="font-semibold text-lg">Open Requirements</h2>
        {opps.map((o) => (
          <div key={o.procurement_id} className="card">
            <div className="flex flex-wrap justify-between items-start gap-3">
              <div>
                <p className="font-semibold text-lg">{o.crop_name} — {o.quantity_kg.toLocaleString()} kg needed</p>
                <p className="text-sm text-gray-500">{o.buyer_name} · {o.target_region} · Grade {o.quality_grade}</p>
                <p className="text-sm text-gray-500">
                  Deadline: {new Date(o.delivery_deadline).toLocaleDateString()}
                  {o.max_price_per_kg ? ` · Budget up to ₹${o.max_price_per_kg}/kg` : ''}
                </p>
              </div>
              <div className="text-right">
                <p className="text-3xl font-bold text-kisan-700">{o.match_score.toFixed(0)}</p>
                <p className="text-xs text-gray-500">match score /100</p>
              </div>
            </div>
            <div className="mt-3 h-2 bg-gray-100 rounded-full overflow-hidden">
              <div className="h-full bg-kisan-500" style={{ width: `${Math.min(100, o.match_score)}%` }} />
            </div>
            <div className="mt-3 flex flex-wrap gap-4 text-sm">
              <span className="text-gray-600">Your supply: <strong>{o.my_quantity_kg} kg</strong></span>
              {o.distance_km != null && <span className="text-gray-600">Distance: <strong>{o.distance_km} km</strong></span>}
            </div>
            <p className="mt-2 text-sm text-gray-700 bg-kisan-50 rounded-lg p-3">{o.explanation}</p>
          </div>
        ))}
        {opps.length === 0 && !error && (
          <div className="card text-gray-500">No open opportunities right now. Check back soon.</div>
        )}
      </div>
    </DashboardLayout>
  );
}
