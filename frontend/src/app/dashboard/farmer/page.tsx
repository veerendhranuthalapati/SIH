'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api, getUser } from '@/lib/api';
import { demandBand, useI18n } from '@/lib/i18n';
import { EmptyState, ErrorState } from '@/components/ui';
import { getCropMedia, FARM_HERO_BG } from '@/lib/cropImages';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';

const ANALYZING_KEYS = [
  'analyzingPrices',
  'analyzingDemand',
  'calculatingLogistics',
  'comparingOptions',
] as const;

function daysUntil(dateStr?: string) {
  if (!dateStr) return null;
  return Math.ceil((new Date(dateStr).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

export default function FarmerDashboard() {
  const { t } = useI18n();
  const [listings, setListings] = useState<any[]>([]);
  const [farm, setFarm] = useState<any>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [opportunities, setOpportunities] = useState<any[]>([]);
  const [strategy, setStrategy] = useState<any>(null);
  const [weather, setWeather] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const user = getUser();

  useEffect(() => {
    api.myListings().then(setListings).catch(() => {});
    api.getFarm().then(setFarm).catch(() => {});
    api.mySales().then(setOrders).catch(() => {});
    api.opportunities().then(setOpportunities).catch(() => {});
  }, []);

  const nextListing = useMemo(() => {
    if (!listings.length) return null;
    return [...listings].sort(
      (a, b) => new Date(a.expected_harvest_date).getTime() - new Date(b.expected_harvest_date).getTime()
    )[0];
  }, [listings]);

  const harvestDays = daysUntil(nextListing?.expected_harvest_date);

  useEffect(() => {
    if (!farm) return;
    api.weatherRisk(farm.location_name || 'Mysuru', nextListing?.crop_name || 'Tomato', harvestDays || 0)
      .then(setWeather)
      .catch(() => {});
  }, [farm, nextListing, harvestDays]);

  useEffect(() => {
    if (!nextListing || !farm) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    api
      .sellingStrategy({
        crop_name: nextListing.crop_name,
        quantity_kg: nextListing.quantity_kg,
        quality_grade: nextListing.quality_grade,
        latitude: farm.latitude,
        longitude: farm.longitude,
        location_name: farm.location_name,
        expected_harvest_date: nextListing.expected_harvest_date,
      })
      .then((d) => {
        if (!cancelled) setStrategy(d);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message || 'Could not generate a recommendation right now.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [nextListing, farm]);

  const simpleReasons = useMemo(() => {
    if (!strategy?.recommended_market || !strategy?.alternatives?.length) return [];
    const rec = strategy.recommended_market;
    const nearest = [...strategy.alternatives].sort(
      (a: any, b: any) => a.distance_km - b.distance_km
    )[0];
    const out: string[] = [];
    if (nearest && rec.expected_price_per_kg > nearest.expected_price_per_kg) {
      out.push('reasonBetterPrice');
    } else if (nearest && rec.distance_km <= nearest.distance_km) {
      out.push('reasonClosest');
    }
    const d = demandBand(Number(rec.demand_score) || 0);
    if (d === 'high' || d === 'medium') out.push('reasonStrongDemand');
    if (nearest && rec.expected_price_per_kg > 0 && rec.logistics_cost_per_kg / rec.expected_price_per_kg < 0.12) {
      out.push('reasonTransportOk');
    }
    if (strategy.expected_net_realization_per_kg >= rec.net_realization_per_kg) {
      out.push('reasonChannelValue');
    }
    if (strategy.selling_window?.start) out.push('reasonGoodTime');
    return out.slice(0, 4);
  }, [strategy]);

  const cropMedia = getCropMedia(nextListing?.crop_name);
  const cropOpportunities = useMemo(() => {
    if (!nextListing) return [];
    return opportunities.filter(
      (o) => o.crop_name?.toLowerCase() === nextListing.crop_name?.toLowerCase()
    );
  }, [opportunities, nextListing]);

  return (
    <DashboardLayout>
      {/* Top Greeting & Location Context Pill */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100/80 border border-emerald-300/60 text-emerald-950 text-xs font-bold shadow-sm">
            <span>📍</span>
            <span>{farm?.location_name || 'Mysuru District, Karnataka'}</span>
            {farm?.acreage && <span>· {farm.acreage} Acres</span>}
          </div>
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-black tracking-tight text-stone-900 mt-1">
            {t((new Date().getHours() < 12 ? 'goodMorning' : new Date().getHours() < 17 ? 'goodAfternoon' : 'goodEvening') as never)}, {user?.full_name?.split(' ')[0] || 'Farmer'}
          </h1>
        </div>

        {weather && (
          <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-white border border-stone-200 shadow-sm">
            <span className="text-2xl">⛅</span>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-black text-stone-900">24°C</span>
                <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full uppercase ${
                  weather.severity === 'HIGH' || weather.severity === 'SEVERE'
                    ? 'bg-rose-100 text-rose-800'
                    : weather.severity === 'MODERATE'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-800'
                }`}>
                  {weather.severity}
                </span>
              </div>
              <p className="text-[11px] font-medium text-stone-500 leading-none mt-0.5">{weather.hazard}</p>
            </div>
          </div>
        )}
      </div>

      {listings.length === 0 && (
        <div className="mt-6">
          <EmptyState
            title={t('noListingsTitle')}
            why={t('noListingsWhy')}
            action={
              <Link href="/dashboard/farmer/listings" className="btn-primary text-sm shadow-md">
                + {t('addListing')}
              </Link>
            }
          />
        </div>
      )}

      {nextListing && (
        <div className="mt-4 space-y-6">
          {/* Main Question Label */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-black uppercase tracking-wider text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
              🌾 {t('whatShouldIDo')}
            </span>
          </div>

          {/* TWO HERO CARDS: YOUR HARVEST + YOUR BEST MARKET */}
          <div className="grid lg:grid-cols-[1fr_1.65fr] gap-5 items-stretch">
            {/* 1. YOUR HARVEST PHOTOGRAPHIC CARD */}
            <div className="rounded-3xl border border-stone-200/80 bg-white overflow-hidden shadow-panel flex flex-col justify-between hover:shadow-lg transition-shadow">
              <div>
                {/* Visual crop photo header */}
                <div className="relative h-44 w-full bg-stone-100 overflow-hidden">
                  <img
                    src={cropMedia.photo}
                    alt={nextListing.crop_name}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                  <div className="absolute top-3 right-3">
                    <span className="text-xs font-black px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-md text-stone-900 shadow-sm">
                      Grade {nextListing.quality_grade}
                    </span>
                  </div>
                  <div className="absolute bottom-3 left-4 right-4 text-white">
                    <p className="text-[10px] font-black uppercase tracking-widest text-emerald-300">
                      {t('yourHarvest')}
                    </p>
                    <h2 className="text-2xl font-black uppercase tracking-tight flex items-center gap-2">
                      <span>{cropMedia.emoji}</span> {nextListing.crop_name}
                    </h2>
                  </div>
                </div>

                {/* Metrics */}
                <div className="p-5">
                  <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-stone-50 border border-stone-200/60">
                    <div>
                      <p className="text-[11px] font-bold text-stone-400 uppercase tracking-wider">{t('quantityKg')}</p>
                      <p className="text-2xl font-black text-stone-900 num mt-0.5">
                        {Number(nextListing.quantity_kg).toLocaleString()} <span className="text-xs font-bold text-stone-500">kg</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-stone-400 uppercase tracking-wider">{t('harvestDate')}</p>
                      <p className="text-base font-bold text-stone-900 mt-1">
                        {harvestDays !== null
                          ? harvestDays <= 0
                            ? `✅ ${t('readyNow')}`
                            : `⏱ ${t('readyIn')} ${harvestDays} ${t('days')}`
                          : '—'}
                      </p>
                    </div>
                  </div>

                  {nextListing.reserved_quantity_kg > 0 && (
                    <div className="mt-3 text-xs bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-amber-900 font-medium flex items-center justify-between">
                      <span>🔒 {nextListing.reserved_quantity_kg} kg committed to B2B</span>
                      <span className="font-bold">{nextListing.quantity_kg - nextListing.reserved_quantity_kg} kg available</span>
                    </div>
                  )}

                  <div className="mt-4 flex items-center justify-between text-xs font-bold">
                    <Link href="/dashboard/farmer/listings" className="text-emerald-800 hover:text-emerald-950 underline flex items-center gap-1">
                      <span>📦 {t('myProduce')} & Manage Crops</span> →
                    </Link>
                  </div>
                </div>
              </div>

              {/* Weather hazard advisory in harvest card */}
              {weather && (
                <div className="p-4 bg-emerald-50/50 border-t border-stone-200/60 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-emerald-950 flex items-center gap-1.5">
                      <span>⛅</span> {weather.hazard}
                    </span>
                    <span className="text-[10px] text-stone-500 font-semibold">{weather.time_window}</span>
                  </div>
                  <p className="text-stone-600 mt-1 leading-relaxed">{weather.advisory}</p>
                </div>
              )}
            </div>

            {/* 2. YOUR BEST MARKET DOMINANT HERO */}
            <div className="rounded-3xl text-stone-50 shadow-hero p-6 sm:p-8 flex flex-col justify-between relative overflow-hidden bg-gradient-to-br from-emerald-950 via-[#0a271b] to-stone-950 border border-emerald-900/60">
              {/* Background ambient field glow */}
              <div className="absolute -top-24 -right-24 w-72 h-72 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute -bottom-24 -left-24 w-72 h-72 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

              <div className="relative z-10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/40 text-xs font-black uppercase tracking-wider">
                    ⭐ #1 {t('bestOption')}
                  </span>
                  {strategy && (
                    <span className="text-xs font-bold text-stone-300">
                      {t('confidence')}: <strong className="text-amber-300 font-black">{(strategy.confidence * 100).toFixed(0)}%</strong>
                    </span>
                  )}
                </div>

                {loading && (
                  <div className="py-12 text-center" aria-live="polite" aria-busy="true">
                    <p className="text-amber-300 font-bold text-lg animate-pulse">{t('thinking')}</p>
                    <ul className="mt-4 space-y-2">
                      {ANALYZING_KEYS.map((k) => (
                        <li key={k} className="text-xs text-stone-300/80">✓ {t(k)}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {!loading && error && <div className="py-8"><ErrorState message={error || t('backendDown')} /></div>}

                {strategy && !loading && !error && (
                  <>
                    <div className="mt-5">
                      <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300/90">
                        {t('recommendedMarket')}
                      </p>
                      <h3 className="text-3xl sm:text-5xl font-black tracking-tight text-white mt-1">
                        {strategy.recommended_market.city}
                      </h3>
                      <p className="text-xs text-stone-300/80 mt-1">
                        {strategy.recommended_market.market_name} · {Math.round(strategy.recommended_market.distance_km)} km haul
                      </p>
                    </div>

                    {/* Breakdown metrics */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 mt-6 p-4 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md">
                      <div>
                        <p className="text-xs font-medium text-stone-300/70">{t('expectedPrice')}</p>
                        <p className="text-xl sm:text-2xl font-black text-white num mt-0.5">
                          ₹{strategy.expected_price}<span className="text-xs font-normal text-stone-300/60">/kg</span>
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-stone-300/70">{t('transport')}</p>
                        <p className="text-xl sm:text-2xl font-black text-white num mt-0.5">
                          ₹{strategy.recommended_market.logistics_cost_per_kg}<span className="text-xs font-normal text-stone-300/60">/kg</span>
                        </p>
                        <p className="text-[10px] text-stone-300/50 mt-0.5">Direct Transport</p>
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <p className="text-xs font-medium text-amber-300">{t('youMayGet')}</p>
                        <p className="text-2xl sm:text-3xl font-black text-amber-300 num mt-0.5">
                          ₹{strategy.expected_net_realization_per_kg}<span className="text-xs font-normal text-amber-300/80">/kg</span>
                        </p>
                      </div>
                    </div>

                    {/* Total Net Realization Highlight */}
                    <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2 p-3.5 rounded-xl bg-amber-400/15 border border-amber-400/30">
                      <span className="text-xs font-bold text-stone-200">
                        {t('estAfterCosts')} (Net Return):
                      </span>
                      <span className="text-2xl sm:text-3xl font-black num text-amber-300">
                        ₹{Number(strategy.expected_net_realization).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                      </span>
                    </div>

                    {/* Why This Market Reason Badges */}
                    {simpleReasons.length > 0 && (
                      <div className="mt-5 pt-4 border-t border-white/10">
                        <p className="text-xs font-black uppercase tracking-[0.16em] text-stone-300/60 mb-2">
                          {t('whyTitle')}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {simpleReasons.map((r) => (
                            <span key={r} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/10 text-xs font-semibold text-stone-100 border border-white/15">
                              ✓ {t(r)}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Primary Actions */}
                    <div className="flex flex-wrap items-center gap-3 mt-6 pt-2">
                      <Link
                        href={`/dashboard/farmer/recommend?id=${nextListing.id}`}
                        className="flex-1 sm:flex-none text-center bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-emerald-950 font-black px-6 py-3.5 rounded-2xl shadow-lg transition-all active:scale-95 text-base"
                      >
                        🌾 {t('sellNow')}
                      </Link>
                      <Link
                        href="/dashboard/farmer/market-opportunities"
                        className="flex-1 sm:flex-none text-center bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold px-5 py-3.5 rounded-2xl transition text-sm"
                      >
                        📍 {t('compareMarkets')}
                      </Link>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* 4-DAY WEATHER PILLS (Inspired by Reference 1 & 2) */}
          <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-panel">
            <div className="flex items-center justify-between pb-3 border-b border-stone-200/60">
              <h3 className="text-sm font-black text-stone-900 flex items-center gap-2">
                <span>⛅</span> Agricultural Weather Forecast & Risk
              </h3>
              <span className="text-[11px] font-bold text-stone-400">IMD Agromet Insights</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
              <div className="p-3.5 rounded-2xl bg-emerald-800 text-white shadow-md text-center">
                <p className="text-xs font-bold text-emerald-200">Today</p>
                <p className="text-2xl font-black my-1">24°C</p>
                <span className="text-2xl block">⛅</span>
                <p className="text-[11px] font-medium text-emerald-100 mt-1">Moderate Rain</p>
              </div>

              <div className="p-3.5 rounded-2xl bg-stone-50 border border-stone-200 text-center">
                <p className="text-xs font-bold text-stone-500">Tue</p>
                <p className="text-2xl font-black text-stone-900 my-1">26°C</p>
                <span className="text-2xl block">🌤️</span>
                <p className="text-[11px] font-medium text-stone-500 mt-1">Partly Cloudy</p>
              </div>

              <div className="p-3.5 rounded-2xl bg-stone-50 border border-stone-200 text-center">
                <p className="text-xs font-bold text-stone-500">Wed</p>
                <p className="text-2xl font-black text-stone-900 my-1">28°C</p>
                <span className="text-2xl block">☀️</span>
                <p className="text-[11px] font-medium text-stone-500 mt-1">Clear Sun</p>
              </div>

              <div className="p-3.5 rounded-2xl bg-stone-50 border border-stone-200 text-center">
                <p className="text-xs font-bold text-stone-500">Thu</p>
                <p className="text-2xl font-black text-stone-900 my-1">27°C</p>
                <span className="text-2xl block">🌦️</span>
                <p className="text-[11px] font-medium text-stone-500 mt-1">Light Showers</p>
              </div>
            </div>
          </div>

          {/* B2B BUYER DEMAND MARKETPLACE */}
          {cropOpportunities.length > 0 && (
            <div className="rounded-3xl border border-stone-200/80 bg-white p-6 shadow-panel">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-stone-200/60">
                <div>
                  <h3 className="text-lg font-black text-stone-900 flex items-center gap-2">
                    <span>🤝</span> {t('b2bOpportunities')}
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {cropOpportunities.length} institutional bulk buyers seeking your {nextListing.crop_name}
                  </p>
                </div>
                <Link
                  href="/dashboard/farmer/opportunities"
                  className="text-xs font-bold text-emerald-800 hover:text-emerald-950 underline"
                >
                  {t('viewDetails')} →
                </Link>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">
                {cropOpportunities.slice(0, 3).map((opp: any) => (
                  <div key={opp.procurement_id} className="p-4 rounded-2xl border border-stone-200/80 bg-[#fdfbf7] flex flex-col justify-between hover:shadow-sm transition">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-stone-900 truncate">{opp.buyer_name}</span>
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                          Grade {opp.quality_grade}
                        </span>
                      </div>
                      <p className="text-xs text-stone-500 mt-1">📍 {opp.target_region}</p>
                      <div className="flex items-baseline justify-between mt-3">
                        <span className="text-xs font-semibold text-stone-500">Demand:</span>
                        <span className="text-base font-black num text-stone-900">{opp.quantity_kg.toLocaleString()} kg</span>
                      </div>
                      <div className="flex items-baseline justify-between mt-1">
                        <span className="text-xs font-semibold text-stone-500">Max Budget:</span>
                        <span className="text-base font-black num text-emerald-800">₹{opp.max_price_per_kg}/kg</span>
                      </div>
                    </div>
                    <Link
                      href="/dashboard/farmer/opportunities"
                      className="mt-4 w-full text-center py-2 px-3 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs transition"
                    >
                      {t('accept')} / {t('view')}
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ASK FARM FLOW AI ADVISOR CARD (Inspired by Reference 2 & 3) */}
          <div className="rounded-3xl border border-amber-400/40 bg-gradient-to-r from-emerald-950 via-[#0d3322] to-stone-950 p-6 text-stone-50 shadow-hero flex flex-col sm:flex-row items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <span className="grid place-items-center w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-500 text-emerald-950 text-2xl font-black shrink-0 shadow-lg">
                🎙
              </span>
              <div>
                <h3 className="text-xl font-black text-white">
                  {t('askFarmFlow')}
                </h3>
                <p className="text-xs text-stone-300/80 mt-1">
                  Ask in English, हिन्दी, ಕನ್ನಡ, or తెలుగు for instant market prices, selling recommendations, and weather.
                </p>
              </div>
            </div>
            <Link
              href="/dashboard/farmer/voice"
              className="w-full sm:w-auto text-center px-6 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-emerald-950 font-black text-sm shadow-md transition active:scale-95 shrink-0"
            >
              🎙 {t('startSpeaking')}
            </Link>
          </div>

          {/* QUICK ACCESS STAT CARDS */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <Link href="/dashboard/farmer/listings" className="p-4 rounded-2xl border border-stone-200/80 bg-white hover:border-emerald-500 transition-all shadow-sm group">
              <span className="text-2xl">📦</span>
              <p className="text-xs text-stone-400 font-semibold mt-2">{t('myListings')}</p>
              <p className="text-xl font-black text-stone-900 num mt-0.5">{listings.length}</p>
            </Link>
            <Link href="/dashboard/farmer/market-opportunities" className="p-4 rounded-2xl border border-stone-200/80 bg-white hover:border-emerald-500 transition-all shadow-sm group">
              <span className="text-2xl">📍</span>
              <p className="text-xs text-stone-400 font-semibold mt-2">{t('navMarketIntel')}</p>
              <p className="text-xl font-black text-stone-900 mt-0.5">6 Mandis</p>
            </Link>
            <Link href="/dashboard/farmer/opportunities" className="p-4 rounded-2xl border border-stone-200/80 bg-white hover:border-emerald-500 transition-all shadow-sm group">
              <span className="text-2xl">🤝</span>
              <p className="text-xs text-stone-400 font-semibold mt-2">{t('b2bOpportunities')}</p>
              <p className="text-xl font-black text-stone-900 num mt-0.5">{opportunities.length}</p>
            </Link>
            <Link href="/dashboard/farmer/sales" className="p-4 rounded-2xl border border-stone-200/80 bg-white hover:border-emerald-500 transition-all shadow-sm group">
              <span className="text-2xl">📋</span>
              <p className="text-xs text-stone-400 font-semibold mt-2">{t('myOrders')}</p>
              <p className="text-xl font-black text-stone-900 num mt-0.5">{orders.length}</p>
            </Link>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
