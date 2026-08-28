'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSearchParams, useRouter } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';

function RecommendContent() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const [listings, setListings] = useState<any[]>([]);
  const [farm, setFarm] = useState<any>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [strategy, setStrategy] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [dispatching, setDispatching] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    api.myListings().then((data) => {
      setListings(data);
      const id = params.get('id');
      if (id) setSelectedId(Number(id));
      else if (data.length) setSelectedId(data[0].id);
    });
    api.getFarm().then(setFarm).catch(() => {});
  }, [params]);

  async function fetchRecommendation() {
    if (!selectedId) return;
    setLoading(true);
    setError('');
    setStrategy(null);
    try {
      const listing = listings.find((l) => l.id === selectedId);
      const data = await api.sellingStrategy({
        crop_name: listing.crop_name,
        quantity_kg: listing.quantity_kg,
        quality_grade: listing.quality_grade,
        latitude: farm?.latitude ?? 12.2958,
        longitude: farm?.longitude ?? 76.6394,
        location_name: farm?.location_name ?? 'Mysuru',
        expected_harvest_date: listing.expected_harvest_date,
      });
      setStrategy(data);
    } catch (e: any) {
      setError(e.message || t('failedRecommendation'));
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmDispatch() {
    if (!strategy || !selectedId) return;
    const listing = listings.find((l) => l.id === selectedId);
    if (!listing) return;

    setDispatching(true);
    setError('');
    try {
      await api.createFarmerDispatch({
        listing_id: selectedId,
        quantity_kg: Number(listing.quantity_kg),
        market_city: strategy.recommended_market.city,
        price_per_kg: Number(strategy.expected_price),
        logistics_cost_per_kg: Number(strategy.recommended_market.logistics_cost_per_kg),
      });
      setSuccessMsg(`✓ Sale locked! Scheduled pickup and dispatch for ${strategy.recommended_market.city} Mandi.`);
      setTimeout(() => {
        router.push('/dashboard/farmer/sales');
      }, 1500);
    } catch (e: any) {
      setError(e.message || 'Failed to place dispatch order');
    } finally {
      setDispatching(false);
    }
  }

  const maxNet = strategy?.comparison?.length
    ? Math.max(...strategy.comparison.map((m: any) => m.net_realization_per_kg))
    : 1;

  return (
    <DashboardLayout>
      <div className="pb-4 border-b border-stone-200">
        <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">🌾 Decision Engine</span>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-stone-900 mt-0.5">{t('aiSellingStrategy')}</h1>
        <p className="text-xs sm:text-sm text-stone-500 mt-0.5">{t('explainableEngine')}</p>
      </div>

      {successMsg && (
        <div className="mt-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-sm font-bold flex items-center gap-2 animate-rise">
          <span>🎉</span> {successMsg}
        </div>
      )}

      {error && (
        <div className="mt-4 p-3.5 rounded-2xl bg-rose-50 border border-rose-300 text-rose-900 text-xs font-bold flex items-center gap-2">
          <span>⚠️</span> {error}
        </div>
      )}

      <div className="mt-6 p-6 rounded-3xl border border-stone-200 bg-white shadow-panel space-y-4">
        <div>
          <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">{t('selectListing')}</label>
          <select
            className="input !py-3 !px-4 !text-sm !rounded-2xl"
            value={selectedId ?? ''}
            onChange={(e) => setSelectedId(Number(e.target.value))}
          >
            {listings.map((l) => (
              <option key={l.id} value={l.id}>
                {l.crop_name} — {l.quantity_kg} kg @ {l.location_name || 'Mysuru'}
              </option>
            ))}
          </select>
        </div>
        <button className="btn-primary !py-3 !text-sm !rounded-2xl font-black shadow-md" onClick={fetchRecommendation} disabled={loading}>
          {loading ? t('analyzingMarkets') : t('generateSellingStrategy')}
        </button>
      </div>

      {strategy && (
        <div className="mt-6 space-y-5 animate-rise">
          {/* Best Market Card with Direct Dispatch Action */}
          <div className="rounded-3xl border border-emerald-900/40 bg-gradient-to-br from-emerald-950 via-[#0b2b1d] to-stone-950 text-white p-6 sm:p-8 shadow-hero relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider px-3 py-1 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30">
                ⭐ {t('bestMarket2')}
              </span>
              <span className="text-xs font-bold text-stone-300">
                Confidence: <strong className="text-amber-300 font-black">{(strategy.confidence * 100).toFixed(0)}%</strong>
              </span>
            </div>

            <div className="flex flex-wrap gap-6 items-end justify-between mt-4">
              <div>
                <h2 className="text-3xl sm:text-4xl font-black text-white">{strategy.recommended_market.city}</h2>
                <p className="text-xs text-stone-300 mt-1">
                  {strategy.recommended_market.market_name}
                  {strategy.recommended_market.district ? ` · ${strategy.recommended_market.district}` : ''}
                </p>
                <div className="flex flex-wrap gap-2 mt-3 text-xs">
                  <span className="px-2.5 py-1 rounded-xl bg-white/10 text-white capitalize border border-white/15">
                    {t('channel')}: {strategy.recommended_channel}
                  </span>
                  <span className="px-2.5 py-1 rounded-xl bg-white/10 text-white capitalize border border-white/15">
                    {t('price')} {t('trend2')}: {strategy.price_trend}
                  </span>
                  <span className="px-2.5 py-1 rounded-xl bg-white/10 text-white border border-white/15">
                    Demand: {Number(strategy.demand_score).toFixed(0)}/100
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 text-right bg-white/5 p-4 rounded-2xl border border-white/10 backdrop-blur-sm">
                <div>
                  <p className="text-[11px] text-stone-400">{t('expectedPrice')}</p>
                  <p className="text-lg sm:text-xl font-black text-white num">₹{strategy.expected_price}/kg</p>
                </div>
                <div>
                  <p className="text-[11px] text-stone-400">{t('logistics2')}</p>
                  <p className="text-lg sm:text-xl font-black text-white num">₹{strategy.recommended_market.logistics_cost_per_kg}/kg</p>
                  <p className="text-[10px] text-stone-400">{strategy.recommended_market.distance_km} km</p>
                </div>
                <div>
                  <p className="text-[11px] text-amber-300">{t('netRealization2')}</p>
                  <p className="text-xl sm:text-2xl font-black text-amber-300 num">₹{strategy.expected_net_realization_per_kg}/kg</p>
                  <p className="text-xs text-amber-200/80">₹{Number(strategy.expected_net_realization).toLocaleString()} total</p>
                </div>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs text-stone-300">
                Window: <strong>{new Date(strategy.selling_window.start).toLocaleDateString()} — {new Date(strategy.selling_window.end).toLocaleDateString()}</strong>
              </div>

              <button
                onClick={handleConfirmDispatch}
                disabled={dispatching}
                className="bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-emerald-950 font-black px-8 py-3.5 rounded-2xl shadow-xl transition active:scale-95 text-sm flex items-center gap-2"
              >
                {dispatching ? (
                  <span>Locking Sale & Scheduling Dispatch...</span>
                ) : (
                  <>
                    <span>🌾 Lock & Dispatch to {strategy.recommended_market.city} Mandi</span>
                    <span>→</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Why This Recommendation */}
          <div className="p-6 rounded-3xl border border-stone-200 bg-white shadow-panel">
            <h3 className="font-black text-stone-900 text-base">{t('whyThisRecommendation')}</h3>
            <ul className="mt-3 space-y-2">
              {strategy.reasons?.map((r: string, i: number) => (
                <li key={i} className="flex gap-2 text-xs sm:text-sm text-stone-700 font-medium">
                  <span className="text-emerald-700 font-bold">✓</span>
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Net Realization Comparison Bar Chart */}
          <div className="p-6 rounded-3xl border border-stone-200 bg-white shadow-panel">
            <h3 className="font-black text-stone-900 text-base mb-4">{t('netRealizationComparison')}</h3>
            <div className="space-y-3.5">
              {strategy.comparison?.map((m: any, i: number) => (
                <div key={i}>
                  <div className="flex justify-between text-xs sm:text-sm mb-1">
                    <span className={i === 0 ? 'font-black text-emerald-950' : 'text-stone-600 font-medium'}>
                      {m.city} — {m.market_name} {i === 0 && '⭐ (Best Net Return)'}
                    </span>
                    <span className={i === 0 ? 'font-black text-emerald-800 text-base' : 'text-stone-600'}>
                      ₹{m.net_realization_per_kg}/kg
                    </span>
                  </div>
                  <div className="h-4 bg-stone-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${i === 0 ? 'bg-emerald-700' : 'bg-stone-400'}`}
                      style={{ width: `${Math.max(4, (m.net_realization_per_kg / maxNet) * 100)}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-stone-400 mt-1">
                    {t('price')} ₹{m.expected_price_per_kg} · {t('logistics2')} ₹{m.logistics_cost_per_kg}/kg ({m.distance_km} km) · {t('demandLabel')} {Number(m.demand_score).toFixed(0)}/100
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

export default function RecommendPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm font-bold">Loading...</div>}>
      <RecommendContent />
    </Suspense>
  );
}
