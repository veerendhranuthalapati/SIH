'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api } from '@/lib/api';
import { useEffect, useState } from 'react';

interface MLModelStats {
  model_type: string;
  model_name: string;
  version: string;
  training_date: string | null;
  dataset_version: string;
  metrics: Record<string, unknown> | null;
  notes: string | null;
  is_active: boolean;
  prediction_count: number;
  error_count: number;
  confidence_distribution: Record<string, number>;
  recent_errors: string[];
}

const TYPE_LABELS: Record<string, string> = {
  price: 'Price Forecasting',
  demand: 'Demand Forecasting',
  matching: 'Buyer Matching',
  window: 'Selling Window',
};

function MetricValue({ k, v }: { k: string; v: unknown }) {
  const display =
    typeof v === 'number' ? v.toLocaleString('en-IN') : String(v);
  return (
    <div className="flex justify-between text-sm border-b last:border-0 py-1">
      <span className="text-gray-500">{k.replace(/_/g, ' ')}</span>
      <span className="font-semibold">{display}</span>
    </div>
  );
}

export default function AdminMLDashboard() {
  const [data, setData] = useState<{ models: MLModelStats[]; disclaimer?: string } | null>(null);

  useEffect(() => {
    api.adminMl().then(setData).catch(() => setData({ models: [] }));
  }, []);

  return (
    <DashboardLayout>
      <h1 className="text-2xl font-bold">ML Model Dashboard</h1>
      <p className="text-gray-600 mt-1">Model versions, measured metrics, prediction activity and errors</p>

      {data?.disclaimer && (
        <div className="card bg-amber-50 border-amber-300 text-amber-900 text-sm mt-4">
          ⓘ {data.disclaimer}
        </div>
      )}

      <div className="mt-6 grid md:grid-cols-2 gap-4">
        {(data?.models ?? []).map((m) => (
          <div key={`${m.model_type}-${m.version}`} className="card">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="font-semibold">{TYPE_LABELS[m.model_type] ?? m.model_type}</h3>
                <p className="text-sm text-gray-500">{m.model_name} @ v{m.version}</p>
              </div>
              <span className={`badge ${m.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>
                {m.is_active ? 'active' : 'inactive'}
              </span>
            </div>

            <dl className="mt-3">
              <MetricValue k="Training date" v={m.training_date ? new Date(m.training_date).toLocaleDateString('en-IN') : '—'} />
              <MetricValue k="Dataset version" v={m.dataset_version} />
              <MetricValue k="Predictions" v={m.prediction_count} />
              <MetricValue k="Errors" v={m.error_count} />
            </dl>

            <div className="mt-3">
              <p className="text-sm font-medium text-gray-700">Measured metrics</p>
              {m.metrics ? (
                Object.entries(m.metrics)
                  .filter(([k]) => !['note', 'status'].includes(k))
                  .map(([k, v]) => <MetricValue key={k} k={k} v={v} />)
              ) : (
                <p className="text-sm text-gray-400 italic">No metrics measured yet — accuracy not claimed.</p>
              )}
              {typeof m.metrics?.note === 'string' && (
                <p className="text-xs text-gray-400 mt-1">{m.metrics.note as string}</p>
              )}
            </div>

            <div className="mt-3">
              <p className="text-sm font-medium text-gray-700">Confidence distribution (last 200)</p>
              <div className="flex gap-3 mt-1">
                {Object.entries(m.confidence_distribution ?? {}).map(([bucket, n]) => (
                  <div key={bucket} className="text-center">
                    <p className="text-lg font-bold">{n}</p>
                    <p className="text-[10px] text-gray-500">{bucket}</p>
                  </div>
                ))}
              </div>
            </div>

            {m.recent_errors.length > 0 && (
              <div className="mt-3">
                <p className="text-sm font-medium text-red-700">Recent errors</p>
                <ul className="list-disc list-inside text-xs text-red-600 mt-1 space-y-0.5">
                  {m.recent_errors.map((e, i) => <li key={i}>{e}</li>)}
                </ul>
              </div>
            )}

            {m.notes && <p className="text-xs text-gray-400 mt-3">{m.notes}</p>}
          </div>
        ))}
        {data && data.models.length === 0 && (
          <div className="card text-gray-500 md:col-span-2">No models registered yet.</div>
        )}
      </div>
    </DashboardLayout>
  );
}
