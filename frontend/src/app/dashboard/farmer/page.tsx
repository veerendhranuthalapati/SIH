'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api, getUser } from '@/lib/api';
import { demandBand, useI18n } from '@/lib/i18n';
import { EmptyState, ErrorState, InfoHint } from '@/components/ui';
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

function greetingKey(): 'Good morning' | 'Good afternoon' | 'Good evening' {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function FarmerDashboard() {
  const { t } = useI18n();
  const [listings, setListings] = useState<any[]>([]);
  const [farm, setFarm] = useState<any>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [opportunities, setOpportunities] = useState<any[]>([]);
  const [strategy, setStrategy] = useState<any>(null);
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

  const harvestDays = daysUntil(nextListing?.expected_harvest_date);
  const otherListings = listings.filter((l) => l.id !== nextListing?.id);

  // Simple, honest reason chips derived from real recommendation values.
  const simpleReasons: string[] = useMemo(() => {
    if (!strategy?.recommended_market || !strategy?.alternatives?.length) return [];
    const rec = strategy.recommended_market;
    const nearest = [...strategy.alternatives].sort(
      (a: any, b: any) => a.distance_km - b.distance_km
    )[0];
    const out: string[] = [];
    if (nearest && rec.expected_price_per_kg > nearest.expected_price_per_kg) out.push('Better price');
    else if (nearest && rec.distance_km <= nearest.distance_km) out.push('Closest market');
    const d = demandBand(Number(rec.demand_score) || 0);
    if (d === 'high' || d === 'medium') out.push('Strong demand');
    if (nearest && rec.expected_price_per_kg > 0 && rec.logistics_cost_per_kg / rec.expected_price_per_kg < 0.1)
      out.push('Transport cost is manageable');
    if (strategy.expected_net_realization_per_kg >= rec.net_realization_per_kg)
      out.push('Channel adds value over open market');
    if (strategy.selling_window?.start) out.push('Good time to sell now');
    return out.slice(0, 4);
  }, [strategy]);

  return (
    <DashboardLayout>
      <p className="label-micro">Decision Cockpit</p>
      <h1 className="text-2xl md:text-[28px] font-bold tracking-tight text-charcoal-900 mt-1">
        {t((new Date().getHours() < 12 ? 'goodMorning' : new Date().getHours() < 17 ? 'goodAfternoon' : 'goodEvening') as never)}, {user?.full_name?.split(' ')[0] || 'Farmer'}
      </h1>

      {listings.length === 0 && (
        <div className="mt-6">
          <EmptyState
            title={t('noListingsTitle')}
            why={t('noListingsWhy')}
            action={
              <Link href="/dashboard/farmer/listings" className="btn-primary text-sm">
                {t('addListing')}
              </Link>
            }
          />
        </div>
      )}

      {nextListing && (
        <>
          {/* The one question that matters */}
          <h2 className="display-hero text-3xl md:text-[42px] text-charcoal-900 mt-4 animate-rise">
            {t('whatShouldIDo')}
          </h2>

          <div className="mt-5 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-5 items-start">
            {/* Your harvest */}
            <div className="card">
              <p className="label-micro">{nextListing.crop_name}</p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-4 mt-3">
                <div>
                  <p className="text-xs text-charcoal-400">{t('quantityKg')}</p>
                  <p className="text-xl font-semibold num">{Number(nextListing.quantity_kg).toLocaleString()} kg</p>
                </div>
                <div>
                  <p className="text-xs text-charcoal-400">{t('grade')}</p>
                  <p className="text-xl font-semibold">{nextListing.quality_grade}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-xs text-charcoal-400">{t('harvestDate')}</p>
                  <p className="text-xl font-semibold">
                    {harvestDays !== null
                      ? harvestDays <= 0
                        ? t('readyNow')
                        : `${t('readyIn')} ${harvestDays} ${t('days')}`
                      : '—'}
                  </p>
                </div>
              </div>
              <Link href="/dashboard/farmer/listings" className="btn-ghost text-sm mt-3 !px-0">
                {t('viewDetails')} →
              </Link>
            </div>

            {/* Dominant recommendation */}
            <div className="panel-hero bg-forest-900 p-6 md:p-7 relative overflow-hidden">
              <div className="relative">
                {loading && (
                  <div aria-live="polite" aria-busy="true">
                    <p className="label-micro-onhero">{t('bestOption')}</p>
                    <ul className="mt-3 space-y-1.5">
                      {ANALYZING_KEYS.map((k) => (
                        <li key={k} className="flex items-center gap-2.5 text-sm text-rice-100/80">
                          <span className="w-1 h-1 rounded-full bg-gold-300/80" />
                          {t(k)}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {!loading && error && <ErrorState message={error || t('backendDown')} />}

                {strategy && !loading && !error && (
                  <>
                    <p className="label-micro-onhero">{t('bestOption')}</p>
                    <p className="display-hero text-3xl md:text-4xl mt-1">
                      {t('sellIn')} {strategy.recommended_market.city}
                    </p>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-6">
                      <div>
                        <p className="label-micro-onhero">{t('expectedPrice')}</p>
                        <p className="text-xl font-semibold num mt-1 text-white">₹{strategy.expected_price}/kg</p>
                      </div>
                      <div>
                        <p className="label-micro-onhero">{t('transport')}</p>
                        <p className="text-xl font-semibold num mt-1 text-white">
                          ₹{strategy.recommended_market.logistics_cost_per_kg}/kg
                        </p>
                        <p className="text-xs text-rice-200/60 mt-0.5">
                          {Math.round(strategy.recommended_market.distance_km)} km
                        </p>
                      </div>
                      <div>
                        <p className="label-micro-onhero flex items-center gap-1.5">
                          {t('howSure')}
                          <InfoHint dark text="Composite model score based on data depth and freshness — not a probability." />
                        </p>
                        <p className="text-xl font-semibold num mt-1 text-gold-300">
                          {(strategy.confidence * 100).toFixed(0)}%
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 rounded-lg bg-gold-400/15 border border-gold-400/30 px-4 py-3 inline-block">
                      <p className="label-micro !text-gold-300">{t('youMayGet')}</p>
                      <p className="text-3xl md:text-4xl font-black num text-gold-300">
                        ₹{strategy.expected_net_realization_per_kg}/kg
                      </p>
                      <p className="text-xs text-rice-200/70 mt-0.5">
                        {t('estAfterCosts')} · ₹{Number(strategy.expected_net_realization).toLocaleString('en-IN', { maximumFractionDigits: 0 })} {t('total')}
                      </p>
                    </div>

                    {simpleReasons.length > 0 && (
                      <div className="mt-5 pt-5 border-t border-white/10">
                        <p className="label-micro-onhero mb-2">{t('whyTitle')}</p>
                        <ul className="flex flex-wrap gap-2">
                          {simpleReasons.map((r) => (
                            <li key={r} className="badge badge-onhero normal-case">✓ {r}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-3 mt-6">
                      <Link href={`/dashboard/farmer/recommend?id=${nextListing.id}`} className="btn-onhero">
                        {t('sellNow')}
                      </Link>
                      <Link
                        href="/dashboard/farmer/market-opportunities"
                        className="inline-flex items-center justify-center bg-white/5 border border-white/15 hover:bg-white/10 hover:border-white/30 text-rice-50 font-medium px-4 py-2.5 rounded-lg transition"
                      >
                        {t('compareMarkets')}
                      </Link>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Simple comparison — best / next / then */}
          {strategy?.comparison?.length > 0 && (
            <div className="card mt-5">
              <div className="flex items-center justify-between gap-3">
                <p className="font-semibold text-charcoal-900">{t('marketRanking')}</p>
                <Link href="/dashboard/farmer/market-opportunities" className="btn-ghost text-sm !px-0">
                  {t('seeAllMarkets')} →
                </Link>
              </div>
              <div className="mt-3 space-y-2">
                {strategy.comparison.slice(0, 3).map((m: any, i: number) => (
                  <div key={m.market_name} className="flex items-center gap-3 rounded-lg border border-charcoal-900/10 px-3 py-2.5">
                    <span
                      className={`shrink-0 w-14 text-center text-[11px] font-black uppercase tracking-wide rounded-md py-1 ${
                        i === 0 ? 'bg-leaf-600 text-white' : 'bg-rice-200 text-charcoal-600'
                      }`}
                    >
                      {i === 0 ? t('bestOption').split(' ')[0] : i === 1 ? 'NEXT' : 'THEN'}
                    </span>
                    <span className="font-semibold text-charcoal-900 min-w-0 truncate">{m.city}</span>
                    <span className="ml-auto shrink-0">
                      <span className={`text-lg font-bold num ${i === 0 ? 'text-leaf-700' : 'text-charcoal-700'}`}>
                        ₹{Number(m.net_realization_per_kg).toFixed(2)}
                      </span>
                      <span className="text-xs text-charcoal-400">/kg · {t('youMayGet').toLowerCase()}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Primary actions */}
          <div className="mt-5 grid grid-cols-3 gap-3">
            {[
              { label: t('sellMyProduce'), href: '/dashboard/farmer/listings', icon: '🌾' },
              { label: t('findBestMarket'), href: '/dashboard/farmer/market-opportunities', icon: '📍' },
              { label: t('myOrders'), href: '/dashboard/farmer/sales', icon: '📦' },
            ].map((a) => (
              <Link key={a.href} href={a.href} className="card flex items-center gap-3 hover:border-forest-300 transition-colors !py-4">
                <span className="text-xl" aria-hidden="true">{a.icon}</span>
                <span className="font-semibold text-charcoal-800 text-sm sm:text-base leading-tight">{a.label}</span>
              </Link>
            ))}
          </div>

          {/* Secondary context */}
          <div className="mt-6 grid md:grid-cols-3 gap-4">
            <div className="card">
              <p className="label-micro">{t('recentOrders')}</p>
              <p className="text-2xl font-bold num mt-1 text-charcoal-900">{orders.length}</p>
              <Link href="/dashboard/farmer/sales" className="btn-ghost text-sm mt-2 !px-0">{t('myOrders')} →</Link>
            </div>
            <div className="card">
              <p className="label-micro">{t('openRequests')}</p>
              <p className="text-2xl font-bold num mt-1 text-charcoal-900">{opportunities.length}</p>
              <Link href="/dashboard/farmer/opportunities" className="btn-ghost text-sm mt-2 !px-0">{t('b2bOpportunities')} →</Link>
            </div>
            <div className="card">
              <p className="label-micro">{t('otherListings')}</p>
              <p className="text-2xl font-bold num mt-1 text-charcoal-900">{otherListings.length}</p>
              <Link href="/dashboard/farmer/listings" className="btn-ghost text-sm mt-2 !px-0">{t('myListings')} →</Link>
            </div>
          </div>
        </>
      )}
    </DashboardLayout>
  );
}
