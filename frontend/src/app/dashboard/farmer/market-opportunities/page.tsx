'use client';

import DashboardLayout from '@/components/DashboardLayout';
import MarketMap from '@/components/MarketMap';
import { api, getUser } from '@/lib/api';
import {
  AnalyzingPanel,
  ConfidenceRing,
  DEMAND_HINT,
  InfoHint,
  Metric,
  MicroLabel,
  NetWaterfall,
} from '@/components/ui';
import { DISCLAIMER, simulateScenario, type ScenarioOutput } from '@/lib/simulator';
import { useI18n } from '@/lib/i18n';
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
  const { t } = useI18n();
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

  const user = getUser();
  const selectedListing = listings.find((l) => l.id === selectedId) ?? null;
  const rec = result?.recommended_market ?? null;
  // "Why not the closest?" — nearest market vs the recommendation, from real values.
  const closest = useMemo(
    () => (result?.comparison?.length ? [...result.comparison].sort((a, b) => a.distance_km - b.distance_km)[0] : null),
    [result],
  );
  const closestDelta =
    rec && closest && closest.city !== rec.city
      ? {
          netGap: rec.net_realization_per_kg - closest.net_realization_per_kg,
          totalGap: rec.net_realization_total - closest.net_realization_total,
          extraKm: Math.round(rec.distance_km - closest.distance_km),
        }
      : null;

  return (
    <DashboardLayout>
      <MicroLabel>{t('offerProfiles')}</MicroLabel>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h1 className="display-hero text-3xl md:text-5xl text-charcoal-900 mt-1">
          {t('whereShouldSell')} {user?.full_name?.split(' ')[0]?.toLowerCase() || 'you'} sell?
        </h1>
        <InfoHint text={DISCLAIMER} />
      </div>
      {selectedListing && (
        <p className="text-charcoal-500 mt-2 text-sm md:text-base">
          {Number(simQty).toLocaleString()} kg {t('gradeDash')}{simGrade} {selectedListing.crop_name}
          {farm?.location_name ? ` · ${farm.location_name}` : ''}
          {simHarvestDate ? ` · ${t('harvestWord')} ${new Date(simHarvestDate).toLocaleDateString()}` : ''}
        </p>
      )}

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
            <label className="block text-sm font-medium mb-1">{t('quantityKgLabel')}</label>
            <input className="input" type="number" min={1} value={simQty}
              onChange={(e) => setSimQty(Math.max(1, Number(e.target.value)))} />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Expected harvest</label>
            <input className="input" type="date" value={simHarvestDate} onChange={(e) => setSimHarvestDate(e.target.value)} />
          </div>
          <div className="flex items-end">
            <button className="btn-primary w-full" onClick={fetchOpportunities} disabled={loading || !farm || listings.length === 0}>
              {loading ? t('analyzingMarkets') : 'Compare Regional Markets'}
            </button>
          </div>
        </div>
        {!farm && <p className="text-sm text-charcoal-500">Set up your farm profile to use your location for distance estimates.</p>}
        {error && <p className="text-red-600 text-sm">{error}</p>}
        <AnalyzingPanel
          active={loading}
          steps={[t('analyzingPrices'), t('analyzingDemand'), t('calculatingLogistics'), t('comparingOptions')]}
        />
      </div>

      {result && result.status !== 'ok' && (
        <div className="mt-4 card border-amber-200 bg-amber-50">
          <h3 className="font-semibold text-amber-900">No suitable market found</h3>
          <p className="text-sm text-amber-800 mt-1">{result.explanation}</p>
        </div>
      )}

      {result?.recommended_market && (
        <>
          {/* BEST MARKET HERO */}
          <div className="panel-hero p-6 md:p-8 mt-5 animate-rise">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="label-micro-onhero">{t('bestMarket')}</p>
                <h2 className="display-hero text-4xl md:text-5xl mt-1">{result.recommended_market.city}</h2>
                <p className="text-rice-200/75 text-sm mt-1.5">
                  {result.recommended_market.market_name}
                  {result.recommended_market.district ? ` · ${result.recommended_market.district}` : ''} ·{' '}
                  {Math.round(result.recommended_market.distance_km)} km {t('fromYourFarm')}
                </p>
              </div>
              <ConfidenceRing value={result.recommended_market.confidence} onHero />
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-5 mt-6 pt-5 border-t border-white/10">
              <Metric label={t('expectedPrice')} value={`${inr(result.recommended_market.expected_price_per_kg)}/kg`} sub={`${t('trend2')}: ${result.recommended_market.price_trend}`} onHero />
              <Metric label={t('transport')} value={`${inr(result.recommended_market.logistics_cost_per_kg)}/kg`} sub={`${Math.round(result.recommended_market.distance_km)} km haul`} onHero />
              <Metric
                label={t('demandLabel')}
                value={`${Number(result.recommended_market.demand_score).toFixed(0)}/100`}
                onHero
              />
              <Metric
                label={t('netRealizationTerm')}
                value={`${inr(result.recommended_market.net_realization_per_kg)}/kg`}
                sub={`${inr(result.recommended_market.net_realization_total)} ${t('total')}`}
                tone="accent"
                onHero
              />
            </div>

            <div className="mt-6 pt-5 border-t border-white/10 grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-6">
              <NetWaterfall
                netLabel={t('netRealization2')}
                rows={[
                  { label: t('expectedPrice'), amount: result.recommended_market.expected_price_per_kg, kind: 'plus' },
                  {
                    label: t('transport'),
                    amount: result.recommended_market.logistics_cost_per_kg,
                    kind: 'minus',
                    note: `${Math.round(result.recommended_market.distance_km)} km`,
                  },
                  {
                    label: 'Fees',
                    amount: result.recommended_market.transaction_cost_total / Math.max(Number(simQty) || 1, 1),
                    kind: 'minus',
                    note: 'market + platform',
                  },
                ]}
                net={result.recommended_market.net_realization_per_kg}
              />
              <div className="flex flex-col justify-center gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <InfoHint dark text={DEMAND_HINT} />
                  <span className="badge badge-onhero capitalize">{t('risk')}: {result.recommended_market.risk_label}</span>
                  {result.recommended_channel && (
                    <span className="badge badge-onhero">
                      Suggested channel: {result.recommended_channel.toUpperCase()}
                      {result.recommended_buyer ? ` · ${result.recommended_buyer}` : ''}
                    </span>
                  )}
                </div>
                {(result.recommended_market.data_stale || result.recommended_market.default_estimate) && (
                  <p className="text-xs text-gold-300 leading-relaxed">
                    Data quality notice:{result.recommended_market.default_estimate ? ' no recent price history for this crop here — platform default estimate used.' : ''}
                    {result.recommended_market.data_stale ? ' Latest market data is older than 10 days.' : ''}
                  </p>
                )}
                {result.selling_window && (
                  <p className="text-sm text-rice-200/80">
                    Forecast selling window:{' '}
                    <strong className="text-rice-50">
                      {new Date(result.selling_window.start).toLocaleDateString()} — {new Date(result.selling_window.end).toLocaleDateString()}
                    </strong>
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* WHY THIS MARKET / WHY NOT THE CLOSEST */}
          <div className="mt-5 grid lg:grid-cols-2 gap-5">
            <div className="card">
              <details open>
                <summary className="font-semibold cursor-pointer text-charcoal-900">{t('whyThisMarket')}</summary>
                <p className="mt-2 text-sm text-charcoal-600 leading-relaxed">{result.explanation}</p>
                <ul className="mt-3 space-y-1.5">
                  {result.recommended_market.reasons.map((r, i) => (
                    <li key={i} className="flex gap-2 text-sm text-charcoal-600"><span className="text-leaf-600 font-bold">✓</span>{r}</li>
                  ))}
                </ul>
                <div className="mt-4 pt-3 border-t border-charcoal-900/10 text-xs text-charcoal-400 space-y-1">
                  <p><strong>Ranking formula (transparent):</strong> {result.formula}</p>
                  <p><strong>Weights used:</strong>{' '}
                    {Object.entries(result.weights_used).map(([k, v]) => `${k.replace('_', ' ')} ${(v * 100).toFixed(0)}%`).join(' · ')}</p>
                  <p><strong>Models:</strong> {Object.entries(result.models_used).map(([k, v]) => `${k}: ${v}`).join(' · ')}</p>
                </div>
              </details>
            </div>

            <div className="card">
              <h3 className="font-semibold text-charcoal-900">{t('whyNotClosest')}</h3>
              {!closest ? (
                <p className="text-sm text-charcoal-500 mt-2">Run an analysis to see the trade-off.</p>
              ) : closest.city === rec!.city ? (
                <p className="text-sm text-charcoal-600 mt-2 leading-relaxed">
                  The nearest market (<strong>{closest.city}, {Math.round(closest.distance_km)} km</strong>) is also the best option here —
                  minimal logistics keeps more of the price, and its expected net of{' '}
                  <strong>{inr(closest.net_realization_per_kg)}/kg</strong> beats every other market.
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-center">
                    <div className="rounded-lg bg-earth-100 p-3">
                      <p className="label-micro">Closest · {closest.city}</p>
                      <p className="text-xl font-bold num text-charcoal-900 mt-1">{inr(closest.net_realization_per_kg)}</p>
                      <p className="text-xs text-charcoal-400">per kg net · {Math.round(closest.distance_km)} km</p>
                    </div>
                    <span className="text-xl font-black text-gold-500">vs</span>
                    <div className="rounded-lg bg-leaf-50 p-3">
                      <p className="label-micro !text-leaf-700">#1 · {rec!.city}</p>
                      <p className="text-xl font-bold num text-leaf-700 mt-1">{inr(rec!.net_realization_per_kg)}</p>
                      <p className="text-xs text-charcoal-400">per kg net · {Math.round(rec!.distance_km)} km</p>
                    </div>
                  </div>
                  {closestDelta && (
                    <>
                      <p className="text-sm text-charcoal-600 leading-relaxed">
                        Hauling <strong>{closestDelta.extraKm} km further</strong> costs only{' '}
                        {inr(rec!.logistics_cost_per_kg - closest.logistics_cost_per_kg)}/kg extra in logistics, while the higher
                        expected price adds {inr(rec!.expected_price_per_kg - closest.expected_price_per_kg)}/kg — a net gain of{' '}
                        <strong className="text-leaf-700">{inr(closestDelta.netGap)}/kg</strong>, or about{' '}
                        <strong className="text-leaf-700">{inr(closestDelta.totalGap)}</strong> on this load.
                      </p>
                      <p className="text-xs text-charcoal-400 leading-relaxed">
                        KISANLINK does not simply pick the highest price or the nearest market — it ranks by expected net
                        realization: price after logistics and fees. Estimates use straight-line distances.
                      </p>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* MAP + MARKET RANKING */}
          <div className="mt-5 grid lg:grid-cols-2 gap-5">
            <div className="card">
              <h3 className="font-semibold mb-3 text-charcoal-900">Regional view</h3>
              <MarketMap
                origin={farm ? { latitude: farm.latitude, longitude: farm.longitude, label: farm.location_name?.split(',')[0] ?? t('myFarmFallback') } : null}
                activeCity={simCity}
                onSelectCity={(city) => {
                  setSimCity(city);
                  const m = result.comparison.find((x) => x.city === city);
                  if (m) setSimPrice(m.expected_price_per_kg);
                }}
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
              <p className="text-xs text-charcoal-400 mt-2">Click a market on the map or in the ranking to test it in the simulator below.</p>
            </div>
            <div className="card">
              <h3 className="font-semibold mb-3 text-charcoal-900">Market ranking — by expected net realization</h3>
              <div className="space-y-2 overflow-auto pr-1" style={{ maxHeight: 400 }}>
                {result.comparison.map((m) => {
                  const isBest = m.rank === 1;
                  const isSelected = simCity === m.city;
                  return (
                    <button
                      key={m.market_name}
                      className={`w-full text-left rounded-lg border p-3 transition-colors ${
                        isSelected ? 'border-charcoal-800 bg-rice-100' : isBest ? 'border-leaf-300 bg-leaf-50/60 hover:bg-leaf-50' : 'border-charcoal-900/10 bg-white hover:bg-rice-50'
                      }`}
                      onClick={() => { setSimCity(m.city); setSimPrice(m.expected_price_per_kg); }}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`grid place-items-center w-7 h-7 rounded-md text-xs font-black shrink-0 ${
                            isBest ? 'bg-leaf-600 text-white' : 'bg-rice-200 text-charcoal-700'
                          }`}
                        >
                          {m.rank}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-charcoal-900 truncate">
                            {m.city} <span className="text-charcoal-400 font-normal text-sm">{m.market_name}</span>
                            {isBest && <span className="badge badge-green ml-2">best</span>}
                          </p>
                          <p className="text-xs text-charcoal-500 mt-0.5">
                            Price {inr(m.expected_price_per_kg)}/kg · logistics {inr(m.logistics_cost_per_kg)}/kg ·{' '}
                            {Math.round(m.distance_km)} km · demand {Number(m.demand_score).toFixed(0)} · confidence{' '}
                            {(m.confidence * 100).toFixed(0)}% · risk {m.risk_label}
                            {m.data_stale ? ' · stale data' : ''}
                          </p>
                          <div className="meter mt-2" aria-hidden="true">
                            <div
                              className={isBest ? 'bg-leaf-500' : 'bg-earth-400'}
                              style={{ width: `${Math.max(4, (m.net_realization_per_kg / maxNetPerKg) * 100)}%` }}
                            />
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className={`text-lg font-bold num ${isBest ? 'text-leaf-700' : 'text-charcoal-900'}`}>
                            {inr(m.net_realization_per_kg)}
                          </p>
                          <p className="text-[11px] text-charcoal-400">net / kg</p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
              {result.excluded_markets.length > 0 && (
                <div className="mt-3 text-xs text-charcoal-400 border-t border-charcoal-900/10 pt-2">
                  <p className="font-medium">{t('excludedFrom')}</p>
                  {result.excluded_markets.map((e) => (
                    <p key={e.market_name}>{e.city}: {e.reason}</p>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* WHAT-IF SIMULATOR */}
          <div className="mt-8">
            <MicroLabel>{t('whatIfSimulator')}</MicroLabel>
            <h2 className="text-xl md:text-2xl font-bold tracking-tight text-charcoal-900 mt-0.5">
              {t('whatHappensIf')}
            </h2>
            <p className="text-charcoal-500 text-sm mt-1">{t('changeAnyInput')}</p>
            <div className="card mt-3 grid md:grid-cols-4 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">{t('quantityKgLabel')}</label>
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
                <p className="text-xs text-gray-400 mt-1">{t('harvestWord')}: {new Date(simHarvestDate).toLocaleDateString()}</p>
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
                <label className="block text-sm font-medium mb-1">{t('expectedPrice')} (₹/kg)</label>
                <input className="input" type="number" min={0} step={0.5} value={simPrice} onChange={(e) => setSimPrice(Math.max(0, Number(e.target.value)))} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">{t('logisticsCost')}</label>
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
                    <div className="rounded-lg bg-gray-50 p-3"><p className="text-gray-500 text-xs">{t('grossRevenue')}</p><p className="text-lg font-bold">{inr(yourScenario.gross_revenue_total)}</p></div>
                    <div className="rounded-lg bg-gray-50 p-3"><p className="text-gray-500 text-xs">{t('logisticsCost')}</p><p className="text-lg font-bold">−{inr(yourScenario.logistics_cost_total)}</p><p className="text-xs text-gray-400">{inr(yourScenario.logistics_cost_per_kg)}/kg</p></div>
                    <div className="rounded-lg bg-gray-50 p-3"><p className="text-gray-500 text-xs">{t('transactionCosts')}</p><p className="text-lg font-bold">−{inr(yourScenario.transaction_cost_total)}</p><p className="text-xs text-gray-400">{t('platformFee')} {yourScenario.platform_fee_percent}%</p></div>
                    <div className="rounded-lg bg-kisan-50 p-3"><p className="text-kisan-700 text-xs">{t('netRealizationTerm')}</p><p className="text-xl font-bold text-kisan-700">{inr(yourScenario.net_realization_total)}</p><p className="text-xs text-kisan-600">{inr(yourScenario.net_realization_per_kg)}/kg</p></div>
                  </div>
                  {yourScenario.adjustments.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {yourScenario.adjustments.map((a) => (
                        <span key={a.label} className="badge bg-gray-100 text-gray-600" title={a.detail}>{a.label}: {a.effect_per_kg >= 0 ? '+' : ''}{inr(a.effect_per_kg)}/kg</span>
                      ))}
                    </div>
                  )}
                  <p className="text-xs text-gray-400 mt-3">
                    {t('effectivePrice')} {inr(yourScenario.effective_price_per_kg)}/kg ({t('quoted')} {inr(yourScenario.quoted_price_per_kg)}).
                  </p>
                </div>

                <div className="card">
                  <h3 className="font-semibold mb-1">{t('scenarioTotal')}</h3>
                  <p className="text-xs text-gray-400 mb-3">{t('estimatedEarnings')}</p>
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
  const { t } = useI18n();
  return (
    <Suspense fallback={<div className="p-8 text-center">{t('loading')}</div>}>
      <OpportunitiesContent />
    </Suspense>
  );
}
