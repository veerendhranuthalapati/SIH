'use client';

import DashboardLayout from '@/components/DashboardLayout';
import MarketMap from '@/components/MarketMap';
import { api } from '@/lib/api';
import { DISCLAIMER, simulateScenario, type ScenarioOutput } from '@/lib/simulator';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';

interface RankedMarket {
  market_name: string;
  city: string;
  district?: string | null;
  state?: string | null;
  latitude: number;
  longitude: number;
  expected_price_per_kg: number;
  price_trend: string;
  distance_km: number;
  logistics_cost_per_kg: number;
  logistics_cost_total: number;
  gross_revenue_total: number;
  transaction_cost_total: number;
  net_realization_per_kg: number;
  net_realization_total: number;
  demand_score: number;
  confidence: number;
  risk_score: number;
  risk_label: string;
  rank_score: number;
  rank_components: Record<string, number>;
  rank: number;
  reasons: string[];
  data_stale: boolean;
  default_estimate: boolean;
}

interface OpportunitiesResponse {
  status: string;
  recommended_market: RankedMarket | null;
  alternatives: RankedMarket[];
  comparison: RankedMarket[];
  weights_used: Record<string, number>;
  formula: string;
  explanation: string;
  excluded_markets: { market_name: string; city: string; reason: string }[];
  recommended_channel: string | null;
  recommended_buyer: string | null;
  selling_window: { start: string; end: string; confidence: number; candidates: { start: string; end: string; expected_price_per_kg: number; score: number }[] } | null;
  models_used: Record<string, string>;
  disclaimer: string;
}

const inr = (n: number) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: n < 100 ? 2 : 0 })}`;

function OpportunitiesContent() {
  const params = useSearchParams();
  const [listings, setListings] = useState<any[]>([]);
  const [farm, setFarm] = useState<any>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [result, setResult] = useState<OpportunitiesResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // What-If simulator inputs (recalculated instantly client-side)
  const [simQty, setSimQty] = useState(1500);
  const [simCity, setSimCity] = useState('');
  const [simGrade, setSimGrade] = useState('A');
  const [simChannel, setSimChannel] = useState<'b2c' | 'b2b'>('b2c');
  const [simPrice, setSimPrice] = useState(25);
  const [simLogisticsMode, setSimLogisticsMode] = useState<'auto' | 'manual'>('auto');
  const [simManualLogistics, setSimManualLogistics] = useState(1);
  const [simSaleDate, setSimSaleDate] = useState(() => new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10));
  const [simHarvestDate, setSimHarvestDate] = useState(() => new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10));

  useEffect(() => {
    api.myListings().then((data) => {
      setListings(data);
      const id = params.get('listing');
      if (id) setSelectedId(Number(id));
      else if (data.length) setSelectedId(data[0].id);
    });
    api.getFarm().then(setFarm).catch(() => {});
  }, [params]);

  async function fetchOpportunities() {
    if (!selectedId || !farm) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const listing = listings.find((l) => l.id === selectedId);
      const data: OpportunitiesResponse = await api.marketOpportunities({
        crop_name: listing.crop_name,
        quantity_kg: Number(simQty) > 0 ? Number(simQty) : listing.quantity_kg,
        quality_grade: simGrade || listing.quality_grade,
        latitude: farm.latitude ?? 12.2958,
        longitude: farm.longitude ?? 76.6394,
        location_name: farm.location_name ?? 'My farm',
        expected_harvest_date: simHarvestDate || listing.expected_harvest_date,
      });
      setResult(data);
      if (data.recommended_market) {
        seedSimulator(listing, data);
      }
    } catch (e: any) {
      setError(e.message || 'Failed to analyze markets');
    } finally {
      setLoading(false);
    }
  }

  function seedSimulator(listing: any, data: OpportunitiesResponse) {
    setSimQty(listing.quantity_kg);
    setSimGrade(listing.quality_grade || 'A');
    setSimHarvestDate(new Date(listing.expected_harvest_date).toISOString().slice(0, 10));
    setSimSaleDate(data.selling_window?.start
      ? new Date(data.selling_window.start).toISOString().slice(0, 10)
      : new Date(listing.expected_harvest_date).toISOString().slice(0, 10));
    setSimChannel((data.recommended_channel as 'b2c' | 'b2b') === 'b2b' ? 'b2b' : 'b2c');
    setSimCity(data.recommended_market!.city);
    setSimPrice(data.recommended_market!.expected_price_per_kg);
    setSimLogisticsMode('auto');
  }

  const selectedMarket = useMemo(
    () => result?.comparison.find((m) => m.city === simCity) ?? result?.recommended_market ?? null,
    [result, simCity],
  );

  const yourScenario: ScenarioOutput | null = useMemo(() => {
    if (!selectedMarket) return null;
    return simulateScenario({
      quantityKg: Math.max(Number(simQty) || 0, 1),
      expectedPricePerKg: Math.max(Number(simPrice) || 0, 0),
      qualityGrade: simGrade,
      channel: simChannel,
      distanceKm: selectedMarket.distance_km,
      logisticsCostPerKg: simLogisticsMode === 'manual' ? Math.max(Number(simManualLogistics) || 0, 0) : null,
      daysAfterHarvest: Math.max(0, Math.round((new Date(simSaleDate).getTime() - new Date(simHarvestDate).getTime()) / 86400000)),
    });
  }, [selectedMarket, simQty, simPrice, simGrade, simChannel, simLogisticsMode, simManualLogistics, simSaleDate, simHarvestDate]);

  // Baselines for the comparison chart: nearest-market plan vs AI-recommended plan vs your scenario.
  const baselineScenarios = useMemo(() => {
    if (!result?.comparison?.length) return [];
    const nearest = [...result.comparison].sort((a, b) => a.distance_km - b.distance_km)[0];
    const rows: { label: string; netPerKg: number; netTotal: number; note: string }[] = [];
    if (nearest && result.recommended_market && nearest.city !== result.recommended_market.city) {
      rows.push({ label: `Current plan · ${nearest.city}`, netPerKg: nearest.net_realization_per_kg, netTotal: nearest.net_realization_total, note: `${Math.round(nearest.distance_km)} km` });
    }
    if (result.recommended_market) {
      rows.push({
        label: `Recommended · ${result.recommended_market.city}`,
        netPerKg: result.recommended_market.net_realization_per_kg,
        netTotal: result.recommended_market.net_realization_total,
        note: `${Math.round(result.recommended_market.distance_km)} km`,
      });
    }
    if (yourScenario && selectedMarket) {
      const isRec = result.recommended_market && selectedMarket.city === result.recommended_market.city;
      rows.push({
        label: `Your scenario · ${selectedMarket.city}${isRec ? '' : ' (changed)'}`,
        netPerKg: yourScenario.net_realization_per_kg,
        netTotal: yourScenario.net_realization_total,
        note: `${simChannel.toUpperCase()} · Grade ${simGrade} · ${yourScenario.quantity_kg} kg`,
      });
    }
    return rows;
  }, [result, yourScenario, selectedMarket, simChannel, simGrade]);

  const maxChartNet = baselineScenarios.length ? Math.max(...baselineScenarios.map((s) => Math.abs(s.netTotal)), 1) : 1;
  const maxNetPerKg = result?.comparison?.length ? Math.max(...result.comparison.map((m) => m.net_realization_per_kg)) : 1;

  return (
    <DashboardLayout>
      <h1 className="text-2xl font-bold">Market Opportunities</h1>
      <p className="text-gray-600 mt-1">
        Compare regional markets by expected net realization — price minus estimated transport and fees.
      </p>
      <div className="mt-3 card bg-blue-50 border-blue-100 text-sm text-blue-900 flex gap-2 items-start">
        <span>ℹ️</span>
        <span>{DISCLAIMER}</span>
      </div>

      <div className="mt-4 card space-y-4">
        <div className="grid md:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Listing</label>
            <select className="input" value={selectedId ?? ''} onChange={(e) => setSelectedId(Number(e.target.value))}>
              {listings.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.crop_name} — {l.quantity_kg} kg @ {l.location_name}
                </option>
              ))}
              {listings.length === 0 && <option value="">No active listings</option>}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Quantity (kg)</label>
            <input className="input" type="number" min={1} value={simQty}
              onChange={(e) => setSimQty(Math.max(1, Number(e.target.value)))} />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Expected harvest</label>
            <input className="input" type="date" value={simHarvestDate} onChange={(e) => setSimHarvestDate(e.target.value)} />
          </div>
          <div className="flex items-end">
            <button className="btn-primary w-full" onClick={fetchOpportunities} disabled={loading || !farm || listings.length === 0}>
              {loading ? 'Analyzing markets…' : 'Compare Regional Markets'}
            </button>
          </div>
        </div>
        {!farm && <p className="text-sm text-gray-500">Set up your farm profile to use your location for distance estimates.</p>}
        {error && <p className="text-red-600 text-sm">{error}</p>}
      </div>

      {result && result.status !== 'ok' && (
        <div className="mt-4 card border-amber-200 bg-amber-50">
          <h3 className="font-semibold text-amber-900">No suitable market found</h3>
          <p className="text-sm text-amber-800 mt-1">{result.explanation}</p>
        </div>
      )}

      {result?.recommended_market && (
        <>
          {/* BEST OPPORTUNITY */}
          <div className="mt-4 card bg-kisan-50 border-kisan-200">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-sm text-kisan-700 font-medium uppercase tracking-wide">Best opportunity (estimated)</p>
                <h2 className="text-3xl font-bold text-kisan-900">{result.recommended_market.city}</h2>
                <p className="text-gray-600">{result.recommended_market.market_name}{result.recommended_market.district ? ` · ${result.recommended_market.district}` : ''}</p>
              </div>
              <div className="flex flex-wrap gap-2 justify-end">
                <span className="badge bg-white text-kisan-800 capitalize">Confidence: {(result.recommended_market.confidence * 100).toFixed(0)}%</span>
                <span className={`badge capitalize ${result.recommended_market.risk_label === 'low' ? 'bg-green-100 text-green-800' : result.recommended_market.risk_label === 'medium' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'}`}>
                  Risk: {result.recommended_market.risk_label}
                </span>
                <span className="badge bg-white text-kisan-800 capitalize">Trend: {result.recommended_market.price_trend}</span>
                {result.recommended_channel && (
                  <span className="badge bg-white text-kisan-800">
                    Suggested channel: {result.recommended_channel.toUpperCase()}{result.recommended_buyer ? ` · ${result.recommended_buyer}` : ''}
                  </span>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mt-4 pt-3 border-t border-kisan-100 text-center md:text-left">
              <div><p className="text-xs text-gray-500">Expected price</p><p className="text-lg font-bold">{inr(result.recommended_market.expected_price_per_kg)}/kg</p></div>
              <div><p className="text-xs text-gray-500">Est. logistics</p><p className="text-lg font-bold">{inr(result.recommended_market.logistics_cost_per_kg)}/kg</p><p className="text-xs text-gray-400">{Math.round(result.recommended_market.distance_km)} km</p></div>
              <div><p className="text-xs text-gray-500">Demand forecast</p><p className="text-lg font-bold">{result.recommended_market.demand_score.toFixed(0)}/100</p></div>
              <div><p className="text-xs text-gray-500">Expected net/kg</p><p className="text-lg font-bold text-kisan-700">{inr(result.recommended_market.net_realization_per_kg)}</p></div>
              <div><p className="text-xs text-gray-500">Expected net total</p><p className="text-xl font-bold text-kisan-700">{inr(result.recommended_market.net_realization_total)}</p></div>
            </div>
            {(result.recommended_market.data_stale || result.recommended_market.default_estimate) && (
              <p className="text-xs text-amber-700 mt-3">
                ⚠ Data quality notice:{result.recommended_market.default_estimate ? ' no recent price history for this crop here — platform default estimate used. ' : ''}
                {result.recommended_market.data_stale ? ' Latest market data is older than 10 days.' : ''}
              </p>
            )}
            {result.selling_window && (
              <p className="text-sm text-gray-600 mt-3">
                Forecast selling window: <strong>{new Date(result.selling_window.start).toLocaleDateString()} — {new Date(result.selling_window.end).toLocaleDateString()}</strong>
              </p>
            )}
          </div>

          {/* WHY */}
          <div className="mt-4 card border-l-4 border-l-kisan-500">
            <details open>
              <summary className="font-semibold cursor-pointer">Why? — reasoning behind this ranking</summary>
              <p className="mt-2 text-sm text-gray-700 leading-relaxed">{result.explanation}</p>
              <ul className="mt-3 space-y-1.5">
                {result.recommended_market.reasons.map((r, i) => (
                  <li key={i} className="flex gap-2 text-sm text-gray-600"><span className="text-kisan-600">✓</span>{r}</li>
                ))}
              </ul>
              <div className="mt-4 pt-3 border-t text-xs text-gray-500 space-y-1">
                <p><strong>Ranking formula (transparent):</strong> {result.formula}</p>
                <p><strong>Weights used:</strong>{' '}
                  {Object.entries(result.weights_used).map(([k, v]) => `${k.replace('_', ' ')} ${(v * 100).toFixed(0)}%`).join(' · ')}</p>
                <p><strong>Models:</strong> {Object.entries(result.models_used).map(([k, v]) => `${k}: ${v}`).join(' · ')}</p>
              </div>
            </details>
          </div>

          {/* MAP + ALTERNATIVES */}
          <div className="mt-4 grid lg:grid-cols-2 gap-4">
            <div className="card">
              <h3 className="font-semibold mb-3">Regional view</h3>
              <MarketMap
                origin={farm ? { latitude: farm.latitude, longitude: farm.longitude, label: farm.location_name?.split(',')[0] ?? 'Your farm' } : null}
                markets={result.comparison.slice(0, 6).map((m) => ({
                  name: m.market_name,
                  city: m.city,
                  latitude: m.latitude,
                  longitude: m.longitude,
                  net_realization_per_kg: m.net_realization_per_kg,
                  expected_price_per_kg: m.expected_price_per_kg,
                  distance_km: m.distance_km,
                  rank: m.rank,
                  is_best: m.rank === 1,
                }))}
              />
            </div>
            <div className="card">
              <h3 className="font-semibold mb-3">Alternative markets (ranked)</h3>
              <div className="space-y-3 overflow-auto" style={{ maxHeight: 380 }}>
                {result.alternatives.map((m) => (
                  <button key={m.market_name} className="w-full text-left rounded-lg border p-3 hover:bg-gray-50"
                    onClick={() => { setSimCity(m.city); setSimPrice(m.expected_price_per_kg); }}>
                    <div className="flex justify-between text-sm">
                      <span className="font-medium">#{m.rank} {m.city} <span className="text-gray-400 font-normal">{m.market_name}</span></span>
                      <span className="font-bold">{inr(m.net_realization_per_kg)}/kg</span>
                    </div>
                    <p className="text-xs text-gray-400 mt-1">
                      Expected ₹{m.expected_price_per_kg}/kg · logistics {inr(m.logistics_cost_per_kg)}/kg ({Math.round(m.distance_km)} km) · demand {m.demand_score.toFixed(0)} · confidence {(m.confidence * 100).toFixed(0)}% · risk {m.risk_label}
                      {m.data_stale ? ' · stale data' : ''}
                    </p>
                    <div className="h-2 bg-gray-100 rounded mt-2 overflow-hidden">
                      <div className="h-full bg-kisan-400 rounded" style={{ width: `${Math.max(4, (m.net_realization_per_kg / maxNetPerKg) * 100)}%` }} />
                    </div>
                  </button>
                ))}
              </div>
              {result.excluded_markets.length > 0 && (
                <div className="mt-3 text-xs text-gray-500 border-t pt-2">
                  <p className="font-medium">Excluded from comparison:</p>
                  {result.excluded_markets.map((e) => (
                    <p key={e.market_name}>{e.city}: {e.reason}</p>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* WHAT-IF SIMULATOR */}
          <div className="mt-6">
            <h2 className="text-xl font-bold">What-If Simulator</h2>
            <p className="text-gray-600 text-sm mt-1">Change any input — the estimate recalculates instantly. Compare against the current and recommended plans.</p>
            <div className="card mt-3 grid md:grid-cols-4 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Quantity (kg)</label>
                <input type="range" min={100} max={20000} step={100} value={simQty} className="w-full accent-green-700"
                  onChange={(e) => setSimQty(Number(e.target.value))} />
                <input className="input mt-1" type="number" min={1} value={simQty} onChange={(e) => setSimQty(Math.max(1, Number(e.target.value)))} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Selling market</label>
                <select className="input" value={simCity} onChange={(e) => {
                  setSimCity(e.target.value);
                  const m = result.comparison.find((x) => x.city === e.target.value);
                  if (m) setSimPrice(m.expected_price_per_kg);
                }}>
                  {result.comparison.map((m) => (
                    <option key={m.market_name} value={m.city}>{m.city} (exp. ₹{m.expected_price_per_kg}/kg)</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Selling date</label>
                <input className="input" type="date" value={simSaleDate} onChange={(e) => setSimSaleDate(e.target.value)} />
                <p className="text-xs text-gray-400 mt-1">Harvest: {new Date(simHarvestDate).toLocaleDateString()}</p>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Channel</label>
                <div className="flex gap-2">
                  <button className={`btn-secondary flex-1 ${simChannel === 'b2c' ? '!border-kisan-500 !text-kisan-700 !bg-kisan-50' : ''}`} onClick={() => setSimChannel('b2c')}>B2C</button>
                  <button className={`btn-secondary flex-1 ${simChannel === 'b2b' ? '!border-kisan-500 !text-kisan-700 !bg-kisan-50' : ''}`} onClick={() => setSimChannel('b2b')}>B2B</button>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Quality grade</label>
                <select className="input" value={simGrade} onChange={(e) => setSimGrade(e.target.value)}>
                  <option value="A">A</option>
                  <option value="B">B</option>
                  <option value="C">C</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Expected price (₹/kg)</label>
                <input className="input" type="number" min={0} step={0.5} value={simPrice} onChange={(e) => setSimPrice(Math.max(0, Number(e.target.value)))} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Logistics cost</label>
                <div className="flex gap-2">
                  <button className={`btn-secondary text-xs px-2 ${simLogisticsMode === 'auto' ? '!border-kisan-500 !text-kisan-700' : ''}`} onClick={() => setSimLogisticsMode('auto')}>Auto ({Math.round(selectedMarket?.distance_km ?? 0)}km)</button>
                  <button className={`btn-secondary text-xs px-2 ${simLogisticsMode === 'manual' ? '!border-kisan-500 !text-kisan-700' : ''}`} onClick={() => setSimLogisticsMode('manual')}>Custom</button>
                </div>
                {simLogisticsMode === 'manual' ? (
                  <input className="input mt-1" type="number" min={0} step={0.1} value={simManualLogistics}
                    onChange={(e) => setSimManualLogistics(Math.max(0, Number(e.target.value)))} />
                ) : (
                  <p className="text-xs text-gray-400 mt-1">Auto: {inr(selectedMarket?.logistics_cost_per_kg ?? 0)}/kg</p>
                )}
              </div>
            </div>

            {yourScenario && (
              <div className="mt-4 grid md:grid-cols-2 gap-4">
                <div className="card">
                  <h3 className="font-semibold mb-3">Your scenario — expected outcome</h3>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div className="rounded-lg bg-gray-50 p-3"><p className="text-gray-500 text-xs">Gross revenue</p><p className="text-lg font-bold">{inr(yourScenario.gross_revenue_total)}</p></div>
                    <div className="rounded-lg bg-gray-50 p-3"><p className="text-gray-500 text-xs">Logistics cost</p><p className="text-lg font-bold">−{inr(yourScenario.logistics_cost_total)}</p><p className="text-xs text-gray-400">{inr(yourScenario.logistics_cost_per_kg)}/kg</p></div>
                    <div className="rounded-lg bg-gray-50 p-3"><p className="text-gray-500 text-xs">Transaction cost</p><p className="text-lg font-bold">−{inr(yourScenario.transaction_cost_total)}</p><p className="text-xs text-gray-400">platform fee {yourScenario.platform_fee_percent}%</p></div>
                    <div className="rounded-lg bg-kisan-50 p-3"><p className="text-kisan-700 text-xs">Expected net realization</p><p className="text-xl font-bold text-kisan-700">{inr(yourScenario.net_realization_total)}</p><p className="text-xs text-kisan-600">{inr(yourScenario.net_realization_per_kg)}/kg</p></div>
                  </div>
                  {yourScenario.adjustments.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {yourScenario.adjustments.map((a) => (
                        <span key={a.label} className="badge bg-gray-100 text-gray-600" title={a.detail}>{a.label}: {a.effect_per_kg >= 0 ? '+' : ''}{inr(a.effect_per_kg)}/kg</span>
                      ))}
                    </div>
                  )}
                  <p className="text-xs text-gray-400 mt-3">
                    Effective price after adjustments: {inr(yourScenario.effective_price_per_kg)}/kg (quoted {inr(yourScenario.quoted_price_per_kg)}).
                  </p>
                </div>

                <div className="card">
                  <h3 className="font-semibold mb-1">Scenario comparison — expected net total</h3>
                  <p className="text-xs text-gray-400 mb-3">Estimated earnings before money moves. Not guaranteed.</p>
                  <div className="space-y-4">
                    {baselineScenarios.map((s, i) => {
                      const isYours = s.label.startsWith('Your scenario');
                      const isRec = s.label.startsWith('Recommended');
                      return (
                        <div key={i}>
                          <div className="flex justify-between text-sm mb-1">
                            <span className={isYours ? 'font-semibold' : isRec ? 'font-semibold text-kisan-800' : 'text-gray-600'}>{s.label}</span>
                            <span className="font-bold">{inr(s.netTotal)} <span className="text-xs text-gray-400 font-normal">({inr(s.netPerKg)}/kg)</span></span>
                          </div>
                          <div className="h-6 bg-gray-100 rounded-md overflow-hidden">
                            <div className={`h-full rounded-md ${isYours ? 'bg-slate-500' : isRec ? 'bg-kisan-600' : 'bg-kisan-300'}`}
                              style={{ width: `${Math.max(4, (Math.max(s.netTotal, 0) / maxChartNet) * 100)}%` }} />
                          </div>
                          <p className="text-xs text-gray-400 mt-0.5">{s.note}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </DashboardLayout>
  );
}

export default function MarketOpportunitiesPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center">Loading...</div>}>
      <OpportunitiesContent />
    </Suspense>
  );
}
