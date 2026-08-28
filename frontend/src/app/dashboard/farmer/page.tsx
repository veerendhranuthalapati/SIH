'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api, getUser } from '@/lib/api';
import { demandBand, useI18n } from '@/lib/i18n';
import { EmptyState, ErrorState, InfoHint } from '@/components/ui';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';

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

  const otherListings = listings.filter((l) => l.id !== nextListing?.id);

  // Honest simple reasons derived from live calculations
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

  const cropIcon = nextListing ? CROP_ICONS[nextListing.crop_name.toLowerCase()] || '🌾' : '🌾';
  const cropOpportunities = useMemo(() => {
    if (!nextListing) return [];
    return opportunities.filter(
      (o) => o.crop_name?.toLowerCase() === nextListing.crop_name?.toLowerCase()
    );
  }, [opportunities, nextListing]);

  return (
    <DashboardLayout>
      {/* Top Greeting & Status Capsule */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-charcoal-900/10">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-forest-700">
            <span>🌿 {t('decisionCockpit')}</span>
            {farm && <span>· 📍 {farm.location_name || farm.name}</span>}
          </div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-charcoal-900 mt-0.5">
            {t((new Date().getHours() < 12 ? 'goodMorning' : new Date().getHours() < 17 ? 'goodAfternoon' : 'goodEvening') as never)}, {user?.full_name?.split(' ')[0] || 'Farmer'}
          </h1>
        </div>

        {weather && (
          <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-white border border-charcoal-900/10 shadow-sm">
            <span className="text-xl">⛅</span>
            <div className="text-xs">
              <p className="font-bold text-charcoal-900 leading-tight">{weather.hazard}</p>
              <p className="text-charcoal-500 text-[11px]">{weather.location} · {weather.time_window}</p>
            </div>
            <span className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase ml-1 ${
              weather.severity === 'HIGH' || weather.severity === 'SEVERE'
                ? 'bg-red-100 text-red-800'
                : weather.severity === 'MODERATE'
                ? 'bg-amber-100 text-amber-800'
                : 'bg-green-100 text-green-800'
            }`}>
              {weather.severity}
            </span>
          </div>
        )}
      </div>

      {listings.length === 0 && (
        <div className="mt-8">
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
        <div className="mt-6 space-y-6">
          {/* Main Question Heading */}
          <div>
            <span className="text-[11px] font-black uppercase tracking-[0.2em] text-forest-600 bg-forest-50 border border-forest-200/60 px-3 py-1 rounded-full">
              {t('whatShouldIDo')}
            </span>
          </div>

          {/* Hero Section: Your Harvest + Your Best Market */}
          <div className="grid lg:grid-cols-[1fr_1.6fr] gap-6 items-stretch">
            {/* YOUR HARVEST CARD */}
            <div className="rounded-2xl border border-charcoal-900/10 bg-white p-6 shadow-panel flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-charcoal-900/10">
                  <p className="text-xs font-black uppercase tracking-[0.16em] text-charcoal-500">
                    {t('yourHarvest')}
                  </p>
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-forest-50 text-forest-800 border border-forest-200">
                    Grade {nextListing.quality_grade}
                  </span>
                </div>

                <div className="flex items-center gap-4 mt-4">
                  <span className="text-4xl sm:text-5xl" aria-hidden="true">{cropIcon}</span>
                  <div>
                    <h2 className="text-2xl sm:text-3xl font-black text-charcoal-900 uppercase tracking-tight">
                      {nextListing.crop_name}
                    </h2>
                    <p className="text-sm font-semibold text-charcoal-600">
                      {farm?.location_name || 'Mysuru District'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 mt-5 p-4 rounded-xl bg-[#fcfaf5] border border-charcoal-900/5">
                  <div>
                    <p className="text-xs font-semibold text-charcoal-400">{t('quantityKg')}</p>
                    <p className="text-2xl font-black num text-charcoal-900 mt-0.5">
                      {Number(nextListing.quantity_kg).toLocaleString()} <span className="text-sm font-bold text-charcoal-500">kg</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-charcoal-400">{t('harvestDate')}</p>
                    <p className="text-lg font-bold text-charcoal-900 mt-1">
                      {harvestDays !== null
                        ? harvestDays <= 0
                          ? `✅ ${t('readyNow')}`
                          : `⏱ ${t('readyIn')} ${harvestDays} ${t('days')}`
                        : '—'}
                    </p>
                  </div>
                </div>

                {/* Stock allocation breakdown if any reserved */}
                {nextListing.reserved_quantity_kg > 0 && (
                  <div className="mt-3 text-xs bg-amber-50 border border-amber-200 rounded-lg p-2.5 text-amber-900 font-medium flex items-center justify-between">
                    <span>🔒 {nextListing.reserved_quantity_kg} kg committed to B2B</span>
                    <span className="font-bold">{nextListing.quantity_kg - nextListing.reserved_quantity_kg} kg available</span>
                  </div>
                )}
              </div>

              {/* Weather warning embedded in harvest card */}
              {weather && (
                <div className="mt-5 pt-4 border-t border-charcoal-900/10">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-charcoal-700 flex items-center gap-1.5">
                      <span>⛅</span> {t('weatherAdvisory')}
                    </p>
                    <span className="text-[10px] font-bold text-charcoal-500">IMD Agromet</span>
                  </div>
                  <p className="text-xs font-bold text-charcoal-900 mt-1.5">{weather.hazard}</p>
                  <p className="text-xs text-charcoal-600 mt-1 leading-relaxed">{weather.advisory}</p>
                </div>
              )}
            </div>

            {/* YOUR BEST MARKET HERO CARD */}
            <div className="rounded-2xl text-rice-50 shadow-hero p-6 sm:p-8 flex flex-col justify-between relative overflow-hidden bg-gradient-to-br from-forest-900 via-forest-950 to-[#081a13] border border-forest-800">
              <div className="relative z-10">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold-400/20 text-gold-300 border border-gold-400/40 text-xs font-black uppercase tracking-wider">
                    ⭐ #1 {t('bestOption')}
                  </span>
                  {strategy && (
                    <span className="text-xs font-bold text-rice-200/80">
                      {t('confidence')}: <strong className="text-gold-300 font-black">{(strategy.confidence * 100).toFixed(0)}%</strong>
                    </span>
                  )}
                </div>

                {loading && (
                  <div className="py-12 text-center" aria-live="polite" aria-busy="true">
                    <p className="text-gold-300 font-bold text-lg animate-pulse">{t('thinking')}</p>
                    <ul className="mt-4 space-y-2">
                      {ANALYZING_KEYS.map((k) => (
                        <li key={k} className="text-xs text-rice-200/70">✓ {t(k)}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {!loading && error && <div className="py-8"><ErrorState message={error || t('backendDown')} /></div>}

                {strategy && !loading && !error && (
                  <>
                    <div className="mt-5">
                      <p className="text-xs font-bold uppercase tracking-[0.2em] text-gold-400/90">
                        {t('recommendedMarket')}
                      </p>
                      <h3 className="text-3xl sm:text-5xl font-black tracking-tight text-white mt-1">
                        {strategy.recommended_market.city}
                      </h3>
                    </div>

                    {/* Price, Logistics, Net Breakdown */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-6 p-4 rounded-xl bg-white/5 border border-white/10 backdrop-blur-sm">
                      <div>
                        <p className="text-xs font-medium text-rice-200/70">{t('expectedPrice')}</p>
                        <p className="text-xl sm:text-2xl font-black text-white num mt-0.5">
                          ₹{strategy.expected_price}<span className="text-xs font-normal text-rice-200/60">/kg</span>
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-rice-200/70">{t('transport')}</p>
                        <p className="text-xl sm:text-2xl font-black text-white num mt-0.5">
                          ₹{strategy.recommended_market.logistics_cost_per_kg}<span className="text-xs font-normal text-rice-200/60">/kg</span>
                        </p>
                        <p className="text-[11px] text-rice-200/50 mt-0.5">
                          {Math.round(strategy.recommended_market.distance_km)} km
                        </p>
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <p className="text-xs font-medium text-gold-300">{t('youMayGet')}</p>
                        <p className="text-2xl sm:text-3xl font-black text-gold-300 num mt-0.5">
                          ₹{strategy.expected_net_realization_per_kg}<span className="text-xs font-normal text-gold-300/80">/kg</span>
                        </p>
                      </div>
                    </div>

                    {/* Total Net Return Highlight */}
                    <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2 p-3 rounded-lg bg-gold-400/15 border border-gold-400/30">
                      <span className="text-xs font-bold text-rice-100">
                        {t('estAfterCosts')}:
                      </span>
                      <span className="text-2xl sm:text-3xl font-black num text-gold-300">
                        ₹{Number(strategy.expected_net_realization).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                      </span>
                    </div>

                    {/* Why This Market? Reason Badges */}
                    {simpleReasons.length > 0 && (
                      <div className="mt-5 pt-4 border-t border-white/10">
                        <p className="text-xs font-black uppercase tracking-[0.16em] text-rice-200/60 mb-2">
                          {t('whyTitle')}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {simpleReasons.map((r) => (
                            <span key={r} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/10 text-xs font-semibold text-rice-100 border border-white/15">
                              ✓ {t(r)}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Primary & Secondary Action Buttons */}
                    <div className="flex flex-wrap items-center gap-3 mt-6 pt-2">
                      <Link
                        href={`/dashboard/farmer/recommend?id=${nextListing.id}`}
                        className="flex-1 sm:flex-none text-center bg-gradient-to-r from-gold-400 to-amber-400 hover:from-gold-300 hover:to-amber-300 text-forest-950 font-black px-6 py-3.5 rounded-xl shadow-lg hover:shadow-xl transition-all transform active:scale-95 text-base"
                      >
                        🌾 {t('sellNow')}
                      </Link>
                      <Link
                        href="/dashboard/farmer/market-opportunities"
                        className="flex-1 sm:flex-none text-center bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold px-5 py-3.5 rounded-xl transition text-sm"
                      >
                        📍 {t('compareMarkets')}
                      </Link>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* B2B BUYER DEMAND SECTION */}
          {cropOpportunities.length > 0 && (
            <div className="rounded-2xl border border-charcoal-900/10 bg-white p-6 shadow-panel">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-charcoal-900/10">
                <div>
                  <h3 className="text-lg font-black text-charcoal-900 flex items-center gap-2">
                    <span>🤝</span> {t('b2bOpportunities')}
                  </h3>
                  <p className="text-xs text-charcoal-500 mt-0.5">
                    {cropOpportunities.length} bulk buyer requirements currently open for your {nextListing.crop_name}
                  </p>
                </div>
                <Link
                  href="/dashboard/farmer/opportunities"
                  className="text-xs font-bold text-forest-700 hover:text-forest-900 underline"
                >
                  {t('viewDetails')} →
                </Link>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">
                {cropOpportunities.slice(0, 3).map((opp: any) => (
                  <div key={opp.procurement_id} className="p-4 rounded-xl border border-charcoal-900/10 bg-[#fcfaf6] flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-charcoal-900 truncate">{opp.buyer_name}</span>
                        <span className="text-[10px] font-black px-2 py-0.5 rounded bg-leaf-100 text-leaf-800">
                          Grade {opp.quality_grade}
                        </span>
                      </div>
                      <p className="text-xs text-charcoal-500 mt-1">📍 {opp.target_region}</p>
                      <div className="flex items-baseline justify-between mt-3">
                        <span className="text-xs font-semibold text-charcoal-600">Demand:</span>
                        <span className="text-base font-black num text-charcoal-900">{opp.quantity_kg.toLocaleString()} kg</span>
                      </div>
                      <div className="flex items-baseline justify-between mt-1">
                        <span className="text-xs font-semibold text-charcoal-600">Max Offer:</span>
                        <span className="text-base font-black num text-leaf-700">₹{opp.max_price_per_kg}/kg</span>
                      </div>
                    </div>
                    <Link
                      href="/dashboard/farmer/opportunities"
                      className="mt-4 w-full text-center py-2 px-3 rounded-lg bg-forest-900 hover:bg-forest-800 text-white font-bold text-xs transition"
                    >
                      {t('accept')} / {t('view')}
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ASK FARM FLOW VOICE / QUERY HERO */}
          <div className="rounded-2xl border border-gold-400/40 bg-gradient-to-r from-forest-950 via-forest-900 to-[#103829] p-6 text-rice-50 shadow-hero flex flex-col sm:flex-row items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <span className="grid place-items-center w-14 h-14 rounded-2xl bg-gold-400 text-forest-950 text-2xl font-black shrink-0 shadow-lg">
                🎙
              </span>
              <div>
                <h3 className="text-xl font-black text-white">
                  {t('askFarmFlow')}
                </h3>
                <p className="text-xs text-rice-200/80 mt-1">
                  Ask in English, हिन्दी, ಕನ್ನಡ, or తెలుగు for instant market prices, selling advice, and weather risk.
                </p>
              </div>
            </div>
            <Link
              href="/dashboard/farmer/voice"
              className="w-full sm:w-auto text-center px-6 py-3 rounded-xl bg-gold-400 hover:bg-gold-300 text-forest-950 font-black text-sm shadow-md transition active:scale-95 shrink-0"
            >
              🎙 {t('startSpeaking')}
            </Link>
          </div>

          {/* QUICK LINKS & SUMMARY CARDS */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Link href="/dashboard/farmer/listings" className="p-4 rounded-xl border border-charcoal-900/10 bg-white hover:border-forest-400 transition-all shadow-sm group">
              <span className="text-2xl">📦</span>
              <p className="text-xs text-charcoal-400 font-semibold mt-2">{t('myListings')}</p>
              <p className="text-xl font-black text-charcoal-900 num mt-0.5">{listings.length}</p>
            </Link>
            <Link href="/dashboard/farmer/market-opportunities" className="p-4 rounded-xl border border-charcoal-900/10 bg-white hover:border-forest-400 transition-all shadow-sm group">
              <span className="text-2xl">📍</span>
              <p className="text-xs text-charcoal-400 font-semibold mt-2">{t('navMarketIntel')}</p>
              <p className="text-xl font-black text-charcoal-900 mt-0.5">6 Mandis</p>
            </Link>
            <Link href="/dashboard/farmer/opportunities" className="p-4 rounded-xl border border-charcoal-900/10 bg-white hover:border-forest-400 transition-all shadow-sm group">
              <span className="text-2xl">🤝</span>
              <p className="text-xs text-charcoal-400 font-semibold mt-2">{t('b2bOpportunities')}</p>
              <p className="text-xl font-black text-charcoal-900 num mt-0.5">{opportunities.length}</p>
            </Link>
            <Link href="/dashboard/farmer/sales" className="p-4 rounded-xl border border-charcoal-900/10 bg-white hover:border-forest-400 transition-all shadow-sm group">
              <span className="text-2xl">📋</span>
              <p className="text-xs text-charcoal-400 font-semibold mt-2">{t('myOrders')}</p>
              <p className="text-xl font-black text-charcoal-900 num mt-0.5">{orders.length}</p>
            </Link>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
