'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api } from '@/lib/api';
import Link from 'next/link';
import { useEffect, useState } from 'react';

export default function B2BDashboard() {
  const [requests, setRequests] = useState<any[]>([]);

  useEffect(() => {
    api.procurements().then(setRequests).catch(() => {});
  }, []);

  return (
    <DashboardLayout>
      <h1 className="text-2xl font-bold">B2B Procurement</h1>
      <p className="text-gray-600 mt-1">Create and manage bulk procurement requirements</p>

      <div className="mt-6 card border-l-4 border-l-kisan-500">
        <h2 className="font-semibold">Demo Requirement</h2>
        <p className="text-gray-600 mt-1">Need 5,000 kg Grade-A tomatoes from Karnataka region</p>
        <Link href="/dashboard/b2b_buyer/aggregate" className="btn-primary inline-block mt-4">
          Run Aggregation →
        </Link>
      </div>

      <div className="mt-6 space-y-4">
        <h2 className="font-semibold">Open Requests</h2>
        {requests.map((r) => (
          <div key={r.id} className="card">
            <div className="flex justify-between items-start">
              <div>
                <p className="font-semibold">{r.crop_name} — {r.quantity_kg.toLocaleString()} kg</p>
                <p className="text-sm text-gray-500">{r.target_region} · Grade {r.quality_grade}</p>
                <p className="text-sm text-gray-500">Deadline: {new Date(r.delivery_deadline).toLocaleDateString()}</p>
              </div>
              <span className="badge bg-yellow-100 text-yellow-800">{r.status}</span>
            </div>
            {r.max_price_per_kg && (
              <p className="mt-2 text-sm">Max budget: ₹{r.max_price_per_kg}/kg</p>
            )}
          </div>
        ))}
      </div>
    </DashboardLayout>
  );
}
