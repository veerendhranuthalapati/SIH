'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useCallback, useEffect, useState } from 'react';

const CROP_ICONS: Record<string, string> = {
  tomato: '🍅',
  tomatoes: '🍅',
  onion: '🧅',
  onions: '🧅',
  potato: '🥔',
  potatoes: '🥔',
  chili: '🌶️',
  carrot: '🥕',
  rice: '🌾',
  wheat: '🌾',
};

function InvitationCard({ plan, onChanged }: { plan: any; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const icon = CROP_ICONS[plan.crop_name?.toLowerCase()] || '🌾';

  async function respond(itemId: number, action: 'accept' | 'decline') {
    setBusy(true);
    setMsg('');
    try {
      const fn = action === 'accept' ? api.acceptAggregationItem : api.declineAggregationItem;
      const res = await fn(plan.aggregation_id, itemId);
      setMsg(
        action === 'accept'
          ? `✓ Participation confirmed! Plan status: ${res.aggregation_status}`
          : `✓ Invitation declined.`
      );
      onChanged();
    } catch (e: any) {
      setMsg(e.message || 'Failed to update invitation status');
    } finally {
      setBusy(false);
    }
  }

  const statusColor: Record<string, string> = {
    pending: 'bg-amber-100 text-amber-900 border-amber-300',
    accepted: 'bg-green-100 text-green-900 border-green-300',
    declined: 'bg-red-100 text-red-900 border-red-300',
  };

  return (
    <div className="rounded-2xl border-2 border-amber-400/60 bg-gradient-to-br from-white to-[#fcfaf4] p-6 shadow-panel">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-stone-200">
        <div className="flex items-center gap-3">
          <span className="text-3xl sm:text-4xl">{icon}</span>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-amber-400/30 text-emerald-950 border border-amber-400">
                Bulk Supply Invitation
              </span>
              <span className="text-xs font-bold capitalize px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800">
                {plan.aggregation_status}
              </span>
            </div>
            <h3 className="text-xl font-black text-stone-900 mt-1">
              {plan.crop_name} Bulk Procurement
            </h3>
            <p className="text-xs text-stone-600 mt-0.5">
              Deliver to <strong>{plan.target_region}</strong> by{' '}
              <strong>{new Date(plan.delivery_deadline).toLocaleDateString('en-IN')}</strong>
            </p>
          </div>
        </div>

        <div className="text-right">
          <p className="text-2xl font-black text-emerald-700 num">
            ₹{Number(plan.my_earnings).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
          </p>
          <p className="text-xs font-semibold text-stone-500">Your Share ({plan.my_total_kg} kg)</p>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        {plan.items.map((item: any) => (
          <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl p-4 border border-stone-200 shadow-sm">
            <div>
              <p className="text-sm font-black text-stone-900">
                {item.quantity_kg} kg <span className="font-normal text-stone-500">at</span> ₹{item.price_per_kg}/kg
              </p>
              <p className="text-xs text-stone-500 mt-0.5">
                Pickup: {item.location || 'Your Registered Farm'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className={`text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${statusColor[item.status] || 'bg-gray-100 text-gray-700'}`}>
                {item.status}
              </span>
              {item.status === 'pending' && (
                <div className="flex items-center gap-2">
                  <button
                    className="bg-emerald-900 hover:bg-emerald-800 text-amber-300 font-bold text-xs py-2 px-4 rounded-lg shadow-sm transition active:scale-95 disabled:opacity-50"
                    disabled={busy}
                    onClick={() => respond(item.id, 'accept')}
                  >
                    ✓ Accept Order
                  </button>
                  <button
                    className="border border-stone-300 hover:bg-stone-100 text-stone-700 font-semibold text-xs py-2 px-3 rounded-lg transition disabled:opacity-50"
                    disabled={busy}
                    onClick={() => respond(item.id, 'decline')}
                  >
                    ✕ Decline
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {msg && (
        <p className="mt-3 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
          {msg}
        </p>
      )}
    </div>
  );
}

export default function OpportunitiesPage() {
  const { t } = useI18n();
  const [opps, setOpps] = useState<any[]>([]);
  const [invites, setInvites] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedOpp, setSelectedOpp] = useState<any | null>(null);
  const [supplyQty, setSupplyQty] = useState('');
  const [supplyPrice, setSupplyPrice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      api.opportunities().then(setOpps).catch((e) => setError(e.message)),
      api.myAggregations().then(setInvites).catch(() => {}),
    ]).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function openSupplyDrawer(o: any) {
    setSelectedOpp(o);
    setSupplyQty(String(o.my_quantity_kg || 1000));
    setSupplyPrice(String(o.max_price_per_kg || 30));
    setSuccessMsg('');
    setError('');
  }

  async function handleProposeSupply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOpp) return;
    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await api.proposeSupply(selectedOpp.procurement_id, {
        quantity_kg: Number(supplyQty),
        price_per_kg: Number(supplyPrice),
      });
      setSuccessMsg(res.message || '✓ Supply commitment confirmed and added to active pipeline!');
      setTimeout(() => {
        setSelectedOpp(null);
        setSuccessMsg('');
        load();
      }, 2000);
    } catch (err: any) {
      setError(err.message || 'Failed to submit supply commitment');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DashboardLayout>
      <div className="pb-4 border-b border-stone-200">
        <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">🤝 Marketplace Demand</span>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-stone-900 mt-0.5">
          {t('b2bOpportunities') || 'Buyers Looking for Your Produce'}
        </h1>
        <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
          Verified institutional and wholesale buyers seeking direct farm aggregation and procurement.
        </p>
      </div>

      {error && <p className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">{error}</p>}
      {successMsg && <p className="mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs font-bold animate-rise">{successMsg}</p>}

      {/* Bulk Invitations Area */}
      {invites.length > 0 && (
        <div className="mt-6">
          <h2 className="text-lg font-black text-stone-900 mb-1 flex items-center gap-2">
            <span>📬</span> Active Order Invitations
          </h2>
          <p className="text-xs text-stone-500 mb-4">
            Buyers combined your harvest into a verified supply plan. Accept to lock your sale.
          </p>
          <div className="space-y-4">
            {invites.map((p) => (
              <InvitationCard key={p.aggregation_id} plan={p} onChanged={load} />
            ))}
          </div>
        </div>
      )}

      {/* Open Buyer Demand */}
      <div className="mt-8 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-stone-900 flex items-center gap-2">
              <span>🌾</span> Open Procurement Requests
            </h2>
            <p className="text-xs text-stone-500">Ranked by produce compatibility, grade matching, and distance.</p>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-stone-100 text-stone-800">
            {opps.length} Opportunities
          </span>
        </div>

        {opps.map((o) => {
          const icon = CROP_ICONS[o.crop_name?.toLowerCase()] || '🌾';
          const isTargeted = selectedOpp?.procurement_id === o.procurement_id;

          return (
            <div
              key={o.procurement_id}
              className={`rounded-3xl border transition-all ${
                isTargeted
                  ? 'border-emerald-600 bg-[#fbfdfa] shadow-lg ring-2 ring-emerald-500/20'
                  : 'border-stone-200 bg-white p-6 shadow-panel hover:border-emerald-400'
              }`}
            >
              <div className="p-6">
                <div className="flex flex-wrap justify-between items-start gap-4">
                  <div className="flex items-start gap-3.5">
                    <span className="text-3xl sm:text-4xl">{icon}</span>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-xl font-black text-stone-900">
                          {o.buyer_name}
                        </h3>
                        <span className="text-xs font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                          Grade {o.quality_grade}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-stone-700 mt-1">
                        Seeking: <strong className="text-stone-900">{o.quantity_kg.toLocaleString()} kg</strong> {o.crop_name}
                      </p>
                      <p className="text-xs text-stone-500 mt-0.5">
                        📍 {o.target_region} · Delivery Deadline: <strong>{new Date(o.delivery_deadline).toLocaleDateString('en-IN')}</strong>
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="text-2xl sm:text-3xl font-black text-emerald-800 num">
                      {o.match_score.toFixed(0)}<span className="text-sm font-bold text-stone-400">/100</span>
                    </p>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">Match Score</p>
                  </div>
                </div>

                {/* Match Progress Meter */}
                <div className="mt-4 h-2 bg-stone-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-emerald-800 rounded-full"
                    style={{ width: `${Math.min(100, Math.max(10, o.match_score))}%` }}
                  />
                </div>

                <div className="grid sm:grid-cols-3 gap-3 mt-4 p-3.5 rounded-2xl bg-[#fcfaf6] border border-stone-200/60 text-xs">
                  <div>
                    <span className="text-stone-400 font-bold uppercase">Your Eligible Stock</span>
                    <p className="font-black text-stone-900 text-base mt-0.5">{o.my_quantity_kg} kg</p>
                  </div>
                  <div>
                    <span className="text-stone-400 font-bold uppercase">Max Buyer Budget</span>
                    <p className="font-black text-emerald-700 text-base mt-0.5">
                      {o.max_price_per_kg ? `₹${o.max_price_per_kg}/kg` : 'Competitive Mandi Rate'}
                    </p>
                  </div>
                  <div>
                    <span className="text-stone-400 font-bold uppercase">Estimated Distance</span>
                    <p className="font-black text-stone-900 text-base mt-0.5">
                      {o.distance_km != null ? `${Math.round(o.distance_km)} km` : 'Local Region'}
                    </p>
                  </div>
                </div>

                <div className="mt-3.5 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/50 text-xs text-emerald-950 font-medium leading-relaxed">
                  💡 <strong>Why this matches:</strong> {o.explanation}
                </div>

                {/* Action Button Bar */}
                <div className="mt-5 pt-4 border-t border-stone-100 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-stone-500">
                    Est. Gross Payout: <strong className="text-emerald-900 font-black">₹{((o.my_quantity_kg || 1000) * (o.max_price_per_kg || 30)).toLocaleString('en-IN')}</strong>
                  </div>

                  <button
                    onClick={() => openSupplyDrawer(o)}
                    className="bg-gradient-to-r from-emerald-900 to-emerald-950 hover:from-emerald-800 hover:to-emerald-900 text-amber-300 font-black px-6 py-2.5 rounded-2xl text-xs shadow-md transition active:scale-95 flex items-center gap-1.5"
                  >
                    <span>🌾 Supply Produce to this Buyer</span>
                    <span>→</span>
                  </button>
                </div>
              </div>

              {/* In-place Supply Commitment Drawer */}
              {isTargeted && (
                <div className="border-t-2 border-emerald-600 bg-emerald-50/40 p-6 rounded-b-3xl animate-rise">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h4 className="text-base font-black text-emerald-950">
                        Confirm Supply Commitment to {o.buyer_name}
                      </h4>
                      <p className="text-xs text-stone-600">
                        Specify how much of your harvest you want to commit to this procurement order.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedOpp(null)}
                      className="text-stone-400 hover:text-stone-700 text-sm font-bold"
                    >
                      ✕ Close
                    </button>
                  </div>

                  <form onSubmit={handleProposeSupply} className="grid sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                        Supply Quantity (kg) *
                      </label>
                      <input
                        type="number"
                        required
                        min="1"
                        max={o.my_quantity_kg || 10000}
                        value={supplyQty}
                        onChange={(e) => setSupplyQty(e.target.value)}
                        className="input !py-2 !px-3 !text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                        Agreed Price (₹/kg) *
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        required
                        value={supplyPrice}
                        onChange={(e) => setSupplyPrice(e.target.value)}
                        className="input !py-2 !px-3 !text-sm"
                      />
                    </div>

                    <div className="flex flex-col justify-end">
                      <div className="text-xs mb-1 font-bold text-emerald-900">
                        Total Value: ₹{(Number(supplyQty || 0) * Number(supplyPrice || 0)).toLocaleString('en-IN')}
                      </div>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="btn-primary !py-2.5 !text-xs font-black shadow-md"
                      >
                        {submitting ? 'Confirming...' : '✓ Confirm Supply Offer'}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          );
        })}

        {opps.length === 0 && !loading && !error && (
          <div className="p-12 text-center bg-white rounded-3xl border border-stone-200">
            <p className="text-4xl mb-2">🤝</p>
            <h3 className="font-bold text-stone-900">No open B2B buyer requirements right now</h3>
            <p className="text-xs text-stone-500 mt-1 max-w-sm mx-auto">
              As soon as institutional buyers and food processors post bulk requirements matching your crops, they will appear here.
            </p>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
