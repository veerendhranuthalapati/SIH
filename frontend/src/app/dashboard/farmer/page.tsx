'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api, getUser } from '@/lib/api';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  ConfidenceRing,
  EmptyState,
  Metric,
  MicroLabel,
  SectionHeading,
  TrendPill,
} from '@/components/ui';

const ANALYZING_STEPS = [
  'Analyzing market prices',
  'Analyzing demand',
  'Calculating logistics',
  'Comparing net realization',
];

function daysUntil(dateStr?: string) {
  if (!dateStr) return null;
  return Math.ceil((new Date(dateStr).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function FarmerDashboard() {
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

  return (
    <DashboardLayout>
      <MicroLabel>Decision Cockpit</MicroLabel>
      <h1 className="text-2xl md:text-[28px] font-bold tracking-tight text-charcoal-900 mt-1">
        {greeting()}, {user?.full_name?.split(' ')[0] || 'Farmer'}
      </h1>
      <p className="text-charcoal-500 mt-1">Here&apos;s the one decision that matters most today.</p>

      {listings.length === 0 && (
        <div className="mt-6">
          <EmptyState
            title="No active listings yet"
            why="Add a produce listing to get a market recommendation."
            action={
              <Link href="/dashboard/farmer/listings" className="btn-primary text-sm">
                Add a listing
              </Link>
            }
          />
        </div>
      )}

      {nextListing && (
        <div className="mt-6 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-5 items-start">
          <div className="card">
            <SectionHeading eyebrow="Your next selling decision" title={nextListing.crop_name} />
            <div className="grid grid-cols-2 gap-4">
              <Metric label="Quantity" value={`${Number(nextListing.quantity_kg).toLocaleString()} kg`} />
              <Metric label="Grade" value={`Grade ${nextListing.quality_grade}`} />
              <Metric label="Location" value={farm?.location_name || '—'} />
              <Metric
                label="Harvest"
                value={harvestDays !== null ? (harvestDays <= 0 ? 'Ready now' : `in ${harvestDays}d`) : '—'}
              />
            </div>
          </div>

          <div className="panel-hero bg-forest-900 p-6 md:p-7">
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(900px 300px at 100% 0%, rgba(95,175,114,0.28), transparent 60%), linear-gradient(160deg, #12372A 0%, #0d2a1f 100%)',
              }}
            />
            <div className="relative">
              {loading && (
                <div aria-live="polite" aria-busy="true">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-block w-2 h-2 rounded-full bg-gold-400 animate-pulse" />
                    <p className="label-micro-onhero">Recommended action</p>
                  </div>
                  <ul className="mt-3 space-y-1.5">
                    {ANALYZING_STEPS.map((s) => (
                      <li key={s} className="flex items-center gap-2.5 text-sm text-rice-100/80">
                        <span className="w-1 h-1 rounded-full bg-gold-300/80" />
                        {s}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {error && !loading && (
                <div>
                  <p className="label-micro-onhero">Recommended action</p>
                  <p className="text-red-300 text-sm mt-2">{error}</p>
                </div>
              )}

              {strategy && !loading && !error && (
                <>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="label-micro-onhero">Recommended action</p>
                      <p className="display-hero text-3xl md:text-4xl mt-1">
                        Sell to {strategy.recommended_market.city}
                      </p>
                      <p className="text-rice-200/70 text-sm mt-1.5">
                        {strategy.recommended_market.market_name}
                        {strategy.recommended_market.district ? ` · ${strategy.recommended_market.district}` : ''}
                        {' · via '}
                        {strategy.recommended_channel}
                        {strategy.recommended_buyer ? ` (${strategy.recommended_buyer})` : ''}
                      </p>
                    </div>
                    <ConfidenceRing value={strategy.confidence} onHero />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6">
                    <Metric label="Expected price" value={`₹${strategy.expected_price}/kg`} onHero />
                    <Metric
                      label="Logistics"
                      value={`₹${strategy.recommended_market.logistics_cost_per_kg}/kg`}
                      sub={`${strategy.recommended_market.distance_km} km`}
                      onHero
                    />
                    <Metric
                      label="Fees"
                      value={`₹${(
                        (strategy.transaction_cost_total ?? 0) / Math.max(nextListing.quantity_kg, 1)
                      ).toFixed(2)}/kg`}
                      sub={`market & platform charges`}
                      onHero
                    />
                    <Metric
                      label="Expected net realization"
                      value={`₹${strategy.expected_net_realization_per_kg}/kg`}
                      sub={`₹${Number(strategy.expected_net_realization).toLocaleString('en-IN', { maximumFractionDigits: 0 })} total`}
                      tone="accent"
                      onHero
                    />
                  </div>
                  {strategy.selling_window?.start && (
                    <p className="text-rice-200/70 text-sm mt-3">
                      Best selling window:{' '}
                      <strong className="text-rice-100">
                        {new Date(strategy.selling_window.start).toLocaleDateString()} – {new Date(strategy.selling_window.end).toLocaleDateString()}
                      </strong>
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 mt-4">
                    <TrendPill trend={strategy.price_trend} />
                    <span className="badge badge-onhero">Demand {Number(strategy.demand_score).toFixed(0)}/100</span>
                  </div>

                  {strategy.reasons?.length > 0 && (
                    <div className="mt-5 pt-5 border-t border-white/10">
                      <p className="label-micro-onhero mb-2">Why?</p>
                      <ul className="space-y-1.5">
                        {strategy.reasons.slice(0, 3).map((r: string, i: number) => (
                          <li key={i} className="text-sm text-rice-100/90 flex gap-2">
                            <span className="text-leaf-300 mt-0.5">✓</span>
                            <span>{r}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-3 mt-6">
                    <Link href={`/dashboard/farmer/recommend?id=${nextListing.id}`} className="btn-onhero">
                      View recommendation
                    </Link>
                    <Link
                      href="/dashboard/farmer/market-opportunities"
                      className="inline-flex items-center justify-center gap-2 bg-white/5 border border-white/15 hover:bg-white/10 hover:border-white/30 text-rice-50 font-medium px-4 py-2.5 rounded-lg transition"
                    >
                      Compare markets
                    </Link>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="mt-8 grid md:grid-cols-3 gap-4">
        <div className="card">
          <MicroLabel>Active listings</MicroLabel>
          <p className="text-2xl font-bold num mt-1 text-charcoal-900">{listings.length}</p>
          <p className="text-xs text-charcoal-400 mt-0.5">
            {listings.reduce((s, l) => s + l.quantity_kg, 0).toLocaleString()} kg listed
          </p>
          <Link href="/dashboard/farmer/listings" className="btn-ghost text-sm mt-2 !px-0">
            Manage listings →
          </Link>
        </div>
        <div className="card">
          <MicroLabel>Recent orders</MicroLabel>
          <p className="text-2xl font-bold num mt-1 text-charcoal-900">{orders.length}</p>
          <p className="text-xs text-charcoal-400 mt-0.5">across B2C and B2B channels</p>
          <Link href="/dashboard/farmer/sales" className="btn-ghost text-sm mt-2 !px-0">
            View sales →
          </Link>
        </div>
        <div className="card">
          <MicroLabel>B2B opportunities</MicroLabel>
          <p className="text-2xl font-bold num mt-1 text-charcoal-900">{opportunities.length}</p>
          <p className="text-xs text-charcoal-400 mt-0.5">open procurement requests near you</p>
          <Link href="/dashboard/farmer/opportunities" className="btn-ghost text-sm mt-2 !px-0">
            Browse →
          </Link>
        </div>
      </div>

      {otherListings.length > 0 && (
        <div className="mt-8">
          <SectionHeading eyebrow="Also on your farm" title="Other active listings" />
          <div className="space-y-2">
            {otherListings.map((l) => (
              <Link
                key={l.id}
                href={`/dashboard/farmer/recommend?id=${l.id}`}
                className="card flex justify-between items-center gap-3 hover:border-forest-300 transition-colors"
              >
                <div>
                  <p className="font-semibold text-charcoal-900">{l.crop_name}</p>
                  <p className="text-sm text-charcoal-500">
                    {Number(l.quantity_kg).toLocaleString()} kg · Grade {l.quality_grade}
                  </p>
                </div>
                <span className="btn-ghost text-sm">Get recommendation →</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
