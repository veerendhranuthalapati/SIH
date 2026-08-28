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
  const { t } = useI18n();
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
    <div className="rounded-2xl border-2 border-gold-400/60 bg-gradient-to-br from-white to-[#fcfaf4] p-6 shadow-panel">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-charcoal-900/10">
        <div className="flex items-center gap-3">
          <span className="text-3xl sm:text-4xl">{icon}</span>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-gold-400/30 text-forest-900 border border-gold-400">
                Bulk Supply Invitation
              </span>
              <span className="text-xs font-bold capitalize px-2 py-0.5 rounded-full bg-forest-50 text-forest-800">
                {plan.aggregation_status}
              </span>
            </div>
            <h3 className="text-xl font-black text-charcoal-900 mt-1">
              {plan.crop_name} Bulk Procurement
            </h3>
            <p className="text-xs text-charcoal-600 mt-0.5">
              Deliver to <strong>{plan.target_region}</strong> by{' '}
              <strong>{new Date(plan.delivery_deadline).toLocaleDateString('en-IN')}</strong>
            </p>
          </div>
        </div>

        <div className="text-right">
          <p className="text-2xl font-black text-leaf-700 num">
            ₹{Number(plan.my_earnings).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
          </p>
          <p className="text-xs font-semibold text-charcoal-500">Your Share ({plan.my_total_kg} kg)</p>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        {plan.items.map((item: any) => (
          <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl p-4 border border-charcoal-900/10 shadow-sm">
            <div>
              <p className="text-sm font-black text-charcoal-900">
                {item.quantity_kg} kg <span className="font-normal text-charcoal-500">at</span> ₹{item.price_per_kg}/kg
              </p>
              <p className="text-xs text-charcoal-500 mt-0.5">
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
                    className="bg-forest-900 hover:bg-forest-800 text-gold-300 font-bold text-xs py-2 px-4 rounded-lg shadow-sm transition active:scale-95 disabled:opacity-50"
                    disabled={busy}
                    onClick={() => respond(item.id, 'accept')}
                  >
                    ✓ Accept Order
                  </button>
                  <button
                    className="border border-charcoal-900/20 hover:bg-gray-100 text-charcoal-700 font-semibold text-xs py-2 px-3 rounded-lg transition disabled:opacity-50"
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
        <p className="mt-3 text-xs font-bold text-forest-800 bg-leaf-50 border border-leaf-200 rounded-lg p-2.5">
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

  return (
    <DashboardLayout>
      <div className="pb-4 border-b border-charcoal-900/10">
        <span className="text-xs font-bold uppercase tracking-wider text-forest-700">🤝 Marketplace Demand</span>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-charcoal-900 mt-0.5">
          {t('b2bOpportunities') || 'Buyers Looking for Your Produce'}
        </h1>
        <p className="text-xs sm:text-sm text-charcoal-500 mt-0.5">
          Verified institutional and wholesale buyers seeking direct farm aggregation and procurement.
        </p>
      </div>

      {error && <p className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">{error}</p>}

      {/* Bulk Invitations Area */}
      {invites.length > 0 && (
        <div className="mt-6">
          <h2 className="text-lg font-black text-charcoal-900 mb-1 flex items-center gap-2">
            <span>📬</span> Active Order Invitations
          </h2>
          <p className="text-xs text-charcoal-500 mb-4">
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
            <h2 className="text-lg font-black text-charcoal-900 flex items-center gap-2">
              <span>🌾</span> Open Procurement Requests
            </h2>
            <p className="text-xs text-charcoal-500">Ranked by produce compatibility, grade matching, and distance.</p>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-rice-200 text-charcoal-800">
            {opps.length} Opportunities
          </span>
        </div>

        {opps.map((o) => {
          const icon = CROP_ICONS[o.crop_name?.toLowerCase()] || '🌾';
          return (
            <div
              key={o.procurement_id}
              className="rounded-2xl border border-charcoal-900/10 bg-white p-6 shadow-panel hover:border-forest-400 transition-all"
            >
              <div className="flex flex-wrap justify-between items-start gap-4">
                <div className="flex items-start gap-3">
                  <span className="text-3xl sm:text-4xl">{icon}</span>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-xl font-black text-charcoal-900">
                        {o.buyer_name}
                      </h3>
                      <span className="text-xs font-bold px-2 py-0.5 rounded bg-leaf-100 text-leaf-800 border border-leaf-200">
                        Grade {o.quality_grade}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-charcoal-700 mt-1">
                      Seeking: <strong className="text-charcoal-900">{o.quantity_kg.toLocaleString()} kg</strong> {o.crop_name}
                    </p>
                    <p className="text-xs text-charcoal-500 mt-0.5">
                      📍 {o.target_region} · Delivery Deadline: <strong>{new Date(o.delivery_deadline).toLocaleDateString('en-IN')}</strong>
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <p className="text-2xl sm:text-3xl font-black text-forest-700 num">
                    {o.match_score.toFixed(0)}<span className="text-sm font-bold text-charcoal-400">/100</span>
                  </p>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-charcoal-400">Match Score</p>
                </div>
              </div>

              {/* Match Progress Meter */}
              <div className="mt-4 h-2 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-leaf-500 to-forest-600 rounded-full"
                  style={{ width: `${Math.min(100, Math.max(10, o.match_score))}%` }}
                />
              </div>

              <div className="grid sm:grid-cols-3 gap-3 mt-4 p-3 rounded-xl bg-[#fcfaf6] border border-charcoal-900/5 text-xs">
                <div>
                  <span className="text-charcoal-500">Your Eligible Stock:</span>
                  <p className="font-black text-charcoal-900 text-sm mt-0.5">{o.my_quantity_kg} kg</p>
                </div>
                <div>
                  <span className="text-charcoal-500">Max Budget:</span>
                  <p className="font-black text-leaf-700 text-sm mt-0.5">
                    {o.max_price_per_kg ? `₹${o.max_price_per_kg}/kg` : 'Competitive Mandi Rate'}
                  </p>
                </div>
                <div>
                  <span className="text-charcoal-500">Estimated Distance:</span>
                  <p className="font-black text-charcoal-900 text-sm mt-0.5">
                    {o.distance_km != null ? `${Math.round(o.distance_km)} km` : 'Local Region'}
                  </p>
                </div>
              </div>

              <div className="mt-4 p-3 rounded-xl bg-forest-50/70 border border-forest-200/50 text-xs text-forest-900 font-medium leading-relaxed">
                💡 <strong>Why this matches:</strong> {o.explanation}
              </div>
            </div>
          );
        })}

        {opps.length === 0 && !loading && !error && (
          <div className="p-12 text-center bg-white rounded-2xl border border-charcoal-900/10">
            <p className="text-4xl mb-2">🤝</p>
            <h3 className="font-bold text-charcoal-900">No open B2B buyer requirements right now</h3>
            <p className="text-xs text-charcoal-500 mt-1 max-w-sm mx-auto">
              As soon as institutional buyers and food processors post bulk requirements matching your crops, they will appear here.
            </p>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
