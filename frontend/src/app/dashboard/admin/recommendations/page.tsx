'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api } from '@/lib/api';
import { useEffect, useState } from 'react';

export default function AdminRecommendationsPage() {
  const [logs, setLogs] = useState<any[]>([]);

  useEffect(() => {
    api.adminRecommendations().then(setLogs).catch(() => {});
  }, []);

  return (
    <DashboardLayout>
      <h1 className="text-2xl font-bold">AI Recommendation Logs</h1>
      <div className="mt-6 space-y-4">
        {logs.map((l) => (
          <div key={l.id} className="card">
            <div className="flex justify-between">
              <p className="font-semibold">{l.crop_name} — {l.quantity_kg} kg</p>
              <span className="text-sm text-gray-500">{new Date(l.created_at).toLocaleString()}</span>
            </div>
            <p className="text-kisan-700 font-medium mt-1">{l.recommended_market} · ₹{l.expected_net_per_kg}/kg net</p>
            <p className="text-sm text-gray-500">Confidence: {(l.confidence * 100).toFixed(0)}%</p>
            <p className="mt-2 text-gray-700 text-sm">{l.explanation}</p>
          </div>
        ))}
        {logs.length === 0 && <p className="text-gray-500">No recommendations logged yet. Generate one as Ravi.</p>}
      </div>
    </DashboardLayout>
  );
}
