'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api } from '@/lib/api';
import { useEffect, useState } from 'react';

const STEPS = ['pending', 'confirmed', 'processing', 'pickup', 'in_transit', 'delivered'];

function StatusTimeline({ status }: { status: string }) {
  const idx = STEPS.indexOf(status);
  if (status === 'cancelled') {
    return <span className="badge bg-red-100 text-red-800">Cancelled</span>;
  }
  return (
    <div className="flex items-center gap-1 flex-wrap">
      {STEPS.map((s, i) => (
        <div key={s} className="flex items-center gap-1">
          <span
            className={`text-xs px-2 py-0.5 rounded-full ${
              i <= idx ? 'bg-kisan-600 text-white' : 'bg-gray-100 text-gray-400'
            }`}
          >
            {s.replace('_', ' ')}
          </span>
          {i < STEPS.length - 1 && <span className="text-gray-300 text-xs">→</span>}
        </div>
      ))}
    </div>
  );
}

export default function SalesPage() {
  const [sales, setSales] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.mySales()
      .then(setSales)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardLayout>
      <h1 className="text-2xl font-bold">My Sales</h1>
      <p className="text-gray-600 mt-1">Orders placed on your listings — consumer and bulk</p>

      {error && <p className="mt-4 text-red-600 text-sm">{error}</p>}
      {loading && <p className="mt-4 text-gray-500">Loading...</p>}

      <div className="mt-6 space-y-4">
        {sales.map((o) => (
          <div key={o.id} className="card">
            <div className="flex flex-wrap justify-between gap-3">
              <div>
                <p className="font-semibold text-lg">
                  Order #{o.id} — {o.crop_name}
                </p>
                <p className="text-sm text-gray-500">
                  {o.quantity_kg.toLocaleString('en-IN')} kg @ ₹{o.price_per_kg}/kg ·{' '}
                  {new Date(o.created_at).toLocaleDateString('en-IN')}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xl font-bold text-kisan-700">
                  ₹{(o.quantity_kg * o.price_per_kg).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                </p>
                <p className="text-xs text-gray-500">
                  + logistics ₹{o.logistics_cost} + fee ₹{o.platform_fee}
                </p>
              </div>
            </div>
            <div className="mt-3">
              <StatusTimeline status={o.status} />
            </div>
          </div>
        ))}
        {!loading && sales.length === 0 && !error && (
          <div className="card text-gray-500">No sales yet. List produce to start selling.</div>
        )}
      </div>
    </DashboardLayout>
  );
}
