'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';

function RecommendContent() {
  const { t } = useI18n();
  const params = useSearchParams();
  const [listings, setListings] = useState<any[]>([]);
  const [farm, setFarm] = useState<any>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [strategy, setStrategy] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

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

  const maxNet = strategy?.comparison?.length
    ? Math.max(...strategy.comparison.map((m: any) => m.net_realization_per_kg))
    : 1;

  return (
    <DashboardLayout>
      <h1 className="text-2xl font-bold">{t('aiSellingStrategy')}</h1>
      <p className="text-gray-600 mt-1">{t('explainableEngine')}</p>

      <div className="mt-6 card space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">{t('selectListing')}</label>
          <select
            className="input"
            value={selectedId ?? ''}
            onChange={(e) => setSelectedId(Number(e.target.value))}
          >
            {listings.map((l) => (
              <option key={l.id} value={l.id}>
                {l.crop_name} — {l.quantity_kg} kg @ {l.location_name}
              </option>
            ))}
          </select>
        </div>
        <button className="btn-primary" onClick={fetchRecommendation} disabled={loading}>
          {loading ? t('analyzingMarkets') : t('generateSellingStrategy')}
        </button>
        {error && <p className="text-red-600 text-sm">{error}</p>}
      </div>

      {strategy && (
        <div className="mt-6 space-y-4">
          <div className="card bg-kisan-50 border-kisan-200">
            <p className="text-sm text-kisan-700 font-medium uppercase tracking-wide">{t('bestMarket2')}</p>
            <div className="flex flex-wrap gap-6 items-end justify-between mt-1">
              <div>
                <p className="text-3xl font-bold text-kisan-900">{strategy.recommended_market.city}</p>
                <p className="text-gray-600">
                  {strategy.recommended_market.market_name}
                  {strategy.recommended_market.district ? ` · ${strategy.recommended_market.district}` : ''}
                </p>
                <div className="flex flex-wrap gap-2 mt-3">
                  <span className="badge bg-white text-kisan-800 capitalize">
                    {t('channel')}: {strategy.recommended_channel}{strategy.recommended_buyer ? ` · ${strategy.recommended_buyer}` : ''}
                  </span>
                  <span className="badge bg-white text-kisan-800">{t('confidence')}: {(strategy.confidence * 100).toFixed(0)}%</span>
                  <span className="badge bg-white text-kisan-800 capitalize">{t('price')} {t('trend2')}: {strategy.price_trend}</span>
                  <span className="badge bg-white text-kisan-800">{t('demandLabel')}: {Number(strategy.demand_score).toFixed(0)}/100</span>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4 text-right">
                <div>
                  <p className="text-xs text-gray-500">{t('expectedPrice')}</p>
                  <p className="text-xl font-bold">₹{strategy.expected_price}/kg</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">{t('logistics2')}</p>
                  <p className="text-xl font-bold">₹{strategy.recommended_market.logistics_cost_per_kg}/kg</p>
                  <p className="text-xs text-gray-400">{strategy.recommended_market.distance_km} km</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">{t('netRealization2')}</p>
                  <p className="text-2xl font-bold text-kisan-700">₹{strategy.expected_net_realization_per_kg}/kg</p>
                  <p className="text-sm text-gray-600">₹{Number(strategy.expected_net_realization).toLocaleString()} total</p>
                </div>
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-kisan-100 grid grid-cols-3 gap-4 text-sm">
              <div><span className="text-gray-500">{t('grossRealization')}</span><p className="font-medium">₹{Number(strategy.gross_realization_total).toLocaleString()}</p></div>
              <div><span className="text-gray-500">{t('transactionCosts')}</span><p className="font-medium">₹{Number(strategy.transaction_cost_total).toLocaleString()}</p></div>
              <div>
                <span className="text-gray-500">{t('sellingWindow')}</span>
                <p className="font-medium">
                  {new Date(strategy.selling_window.start).toLocaleDateString()} — {new Date(strategy.selling_window.end).toLocaleDateString()}
                </p>
              </div>
            </div>
          </div>

          <div className="card border-l-4 border-l-kisan-500">
            <h3 className="font-semibold">{t('whyThisRecommendation')}</h3>
            <ul className="mt-3 space-y-2">
              {strategy.reasons?.map((r: string, i: number) => (
                <li key={i} className="flex gap-2 text-sm text-gray-700">
                  <span className="text-kisan-600 mt-0.5">✓</span>
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="card">
            <h3 className="font-semibold mb-4">{t('netRealizationComparison')}</h3>
            <div className="space-y-3">
              {strategy.comparison?.map((m: any, i: number) => (
                <div key={i}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className={i === 0 ? 'font-semibold text-kisan-800' : 'text-gray-600'}>
                      {m.city} — {m.market_name} {i === 0 && '(best)'}
                    </span>
                    <span className={i === 0 ? 'font-bold text-kisan-700' : 'text-gray-600'}>
                      ₹{m.net_realization_per_kg}/kg
                    </span>
                  </div>
                  <div className="h-5 bg-gray-100 rounded-md overflow-hidden">
                    <div
                      className={`h-full rounded-md ${i === 0 ? 'bg-kisan-600' : 'bg-kisan-300'}`}
                      style={{ width: `${Math.max(4, (m.net_realization_per_kg / maxNet) * 100)}%` }}
                    />
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {t('price')} ₹{m.expected_price_per_kg} · {t('logistics2')} ₹{m.logistics_cost_per_kg}/kg ({m.distance_km} km) · {t('demandLabel')} {Number(m.demand_score).toFixed(0)}/100
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <h3 className="font-semibold mb-3">{t('candidateWindows')}</h3>
            <div className="grid md:grid-cols-3 gap-3">
              {strategy.selling_window.candidates?.map((c: any, i: number) => (
                <div key={i} className={`rounded-lg p-3 text-sm ${i === 0 ? 'bg-kisan-50 border border-kisan-200' : 'bg-gray-50'}`}>
                  <p className="font-medium">
                    {new Date(c.start).toLocaleDateString()} — {new Date(c.end).toLocaleDateString()}
                  </p>
                  <p className="text-gray-600">₹{c.expected_price_per_kg}/kg {t('expected')}</p>
                  <p className="text-xs text-gray-400">{t('score')} {c.score}</p>
                </div>
              ))}
            </div>
          </div>

          <details className="card">
            <summary className="font-semibold cursor-pointer">{t('fullAiExplanation')}</summary>
            <p className="mt-3 text-gray-700 leading-relaxed text-sm">{strategy.explanation}</p>
          </details>
        </div>
      )}
    </DashboardLayout>
  );
}

export default function RecommendPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center">Loading...</div>}>
      <RecommendContent />
    </Suspense>
  );
}
