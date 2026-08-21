'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api } from '@/lib/api';
import Link from 'next/link';
import { useEffect, useState } from 'react';

export default function AdminDashboard() {
  const [stats, setStats] = useState<any>(null);

  useEffect(() => {
    api.adminStats().then(setStats).catch(() => {});
  }, []);

  return (
    <DashboardLayout>
      <h1 className="text-2xl font-bold">Admin Dashboard</h1>

      {stats && (
        <div className="mt-6 grid md:grid-cols-3 lg:grid-cols-6 gap-4">
          {[
            { label: 'Users', value: stats.total_users },
            { label: 'Farmers', value: stats.total_farmers },
            { label: 'Orders', value: stats.total_orders },
            { label: 'Revenue', value: `₹${stats.total_revenue?.toLocaleString()}` },
            { label: 'Open Procurements', value: stats.open_procurements },
            { label: 'AI Recommendations', value: stats.recent_recommendations },
          ].map((s) => (
            <div key={s.label} className="card text-center">
              <p className="text-sm text-gray-500">{s.label}</p>
              <p className="text-2xl font-bold mt-1">{s.value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="mt-8 grid md:grid-cols-2 gap-4">
        <Link href="/dashboard/admin/users" className="card hover:border-kisan-300 transition">
          <h3 className="font-semibold">Manage Users</h3>
          <p className="text-sm text-gray-500 mt-1">View and verify farmers, buyers, logistics providers</p>
        </Link>
        <Link href="/dashboard/admin/recommendations" className="card hover:border-kisan-300 transition">
          <h3 className="font-semibold">AI Recommendation Logs</h3>
          <p className="text-sm text-gray-500 mt-1">Inspect explainable AI outputs and confidence scores</p>
        </Link>
      </div>
    </DashboardLayout>
  );
}
