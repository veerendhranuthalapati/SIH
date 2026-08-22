'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api } from '@/lib/api';
import Link from 'next/link';
import { useEffect, useState } from 'react';

export default function FarmerDashboard() {
  const [listings, setListings] = useState<any[]>([]);
  const [farm, setFarm] = useState<any>(null);

  useEffect(() => {
    api.myListings().then(setListings).catch(() => {});
    api.getFarm().then(setFarm).catch(() => {});
  }, []);

  return (
    <DashboardLayout>
      <h1 className="text-2xl font-bold text-gray-900">Farmer Dashboard</h1>
      <p className="text-gray-600 mt-1">Welcome back! Manage your produce and get AI selling recommendations.</p>

      <div className="mt-6 grid md:grid-cols-3 gap-4">
        <div className="card">
          <p className="text-sm text-gray-500">Farm Location</p>
          <p className="text-lg font-semibold mt-1">{farm?.location_name || 'Mysuru, Karnataka'}</p>
        </div>
        <div className="card">
          <p className="text-sm text-gray-500">Active Listings</p>
          <p className="text-lg font-semibold mt-1">{listings.length}</p>
        </div>
        <div className="card">
          <p className="text-sm text-gray-500">Total Quantity Listed</p>
          <p className="text-lg font-semibold mt-1">{listings.reduce((s, l) => s + l.quantity_kg, 0).toLocaleString()} kg</p>
        </div>
      </div>

      <div className="mt-8 card border-l-4 border-l-kisan-500">
        <h2 className="font-semibold">Demo: Ravi&apos;s Tomatoes</h2>
        <p className="text-gray-600 mt-2 text-sm">
          1,500 kg Grade-A tomatoes, harvest in 5 days from Mysuru. Compare Bengaluru, Mysuru, Hubballi, and Hyderabad markets by expected net realization.
        </p>
        <div className="flex flex-wrap gap-3 mt-4">
          <Link href="/dashboard/farmer/market-opportunities" className="btn-primary inline-block">
            Compare Markets →
          </Link>
          <Link href="/dashboard/farmer/recommend" className="btn-secondary inline-block">
            Get AI Recommendation
          </Link>
        </div>
      </div>

      <div className="mt-6">
        <h2 className="font-semibold mb-3">Your Listings</h2>
        {listings.length === 0 ? (
          <p className="text-gray-500">No listings yet.</p>
        ) : (
          <div className="space-y-3">
            {listings.map((l) => (
              <div key={l.id} className="card flex justify-between items-center gap-3">
                <div>
                  <p className="font-medium">{l.crop_name} — {l.quantity_kg} kg (Grade {l.quality_grade})</p>
                  <p className="text-sm text-gray-500">Harvest: {new Date(l.expected_harvest_date).toLocaleDateString()}</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <Link href={`/dashboard/farmer/market-opportunities?listing=${l.id}`} className="btn-secondary text-sm">Markets</Link>
                  <Link href={`/dashboard/farmer/recommend?id=${l.id}`} className="btn-secondary text-sm">Recommend</Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
