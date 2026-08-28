'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useEffect, useState } from 'react';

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

const STAGES = [
  { key: 'confirmed', label: 'Confirmed', icon: '✓' },
  { key: 'processing', label: 'Supply Secured', icon: '✓' },
  { key: 'pickup', label: 'Logistics Assigned', icon: '🚚' },
  { key: 'in_transit', label: 'In Transit', icon: '🛣️' },
  { key: 'delivered', label: 'Delivered', icon: '✅' },
];

function getStageIndex(status: string): number {
  switch (status?.toLowerCase()) {
    case 'pending': return 0;
    case 'confirmed': return 1;
    case 'processing': return 1;
    case 'pickup':
    case 'pickup_scheduled': return 2;
    case 'in_transit': return 3;
    case 'delivered': return 4;
    default: return 0;
  }
}

function OrderTimeline({ status }: { status: string }) {
  const currentIdx = getStageIndex(status);
  const isCancelled = status === 'cancelled';

  if (isCancelled) {
    return (
      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-100 text-red-800 text-xs font-bold border border-red-200">
        <span>✕</span> Order Cancelled (Inventory Released)
      </div>
    );
  }

  return (
    <div className="w-full pt-3">
      <div className="flex items-center justify-between relative">
        {/* Progress Bar Background */}
        <div className="absolute top-1/2 left-0 right-0 h-1 bg-gray-200 -translate-y-1/2 z-0" />
        <div
          className="absolute top-1/2 left-0 h-1 bg-leaf-600 -translate-y-1/2 z-0 transition-all duration-500"
          style={{ width: `${(currentIdx / (STAGES.length - 1)) * 100}%` }}
        />

        {STAGES.map((s, i) => {
          const isDone = i <= currentIdx;
          const isCurrent = i === currentIdx;
          return (
            <div key={s.key} className="flex flex-col items-center relative z-10">
              <span
                className={`grid place-items-center w-7 h-7 rounded-full text-xs font-black transition-all ${
                  isDone
                    ? 'bg-forest-900 text-gold-300 ring-4 ring-white shadow-md'
                    : 'bg-white text-gray-400 border-2 border-gray-300'
                } ${isCurrent ? 'scale-110' : ''}`}
              >
                {isDone ? s.icon : i + 1}
              </span>
              <span
                className={`text-[10px] font-bold mt-1 text-center max-w-[65px] ${
                  isDone ? 'text-forest-900' : 'text-gray-400'
                }`}
              >
                {s.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function SalesPage() {
  const { t } = useI18n();
  const [sales, setSales] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    load();
  }, []);

  function load() {
    setLoading(true);
    api.mySales()
      .then(setSales)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }

  async function cancel(orderId: number) {
    if (!confirm('Are you sure you want to cancel this order? Committed inventory will be returned to your available stock.')) return;
    try {
      await api.cancelOrder(orderId);
      load();
    } catch (e: any) {
      alert(e.message || 'Failed to cancel order');
    }
  }

  return (
    <DashboardLayout>
      <div className="pb-4 border-b border-charcoal-900/10">
        <span className="text-xs font-bold uppercase tracking-wider text-forest-700">📋 Fulfilment & Sales</span>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-charcoal-900 mt-0.5">
          {t('mySalesTitle') || 'My Orders & Dispatches'}
        </h1>
        <p className="text-xs sm:text-sm text-charcoal-500 mt-0.5">
          Track real-time order lifecycle, pickup scheduling, transit progress, and earnings settlement.
        </p>
      </div>

      {error && <p className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">{error}</p>}
      {loading && <p className="mt-6 text-charcoal-500 font-medium text-sm">{t('loading')}...</p>}

      <div className="mt-6 space-y-5">
        {sales.map((o) => {
          const icon = CROP_ICONS[o.crop_name?.toLowerCase()] || '🌾';
          const gross = (o.quantity_kg || 0) * (o.price_per_kg || 0);
          const net = Math.max(0, gross - (o.logistics_cost || 0) - (o.platform_fee || 0));
          const canCancel = o.status === 'pending' || o.status === 'confirmed';

          return (
            <div
              key={o.id}
              className="rounded-2xl border border-charcoal-900/10 bg-white p-6 shadow-panel hover:border-forest-400/50 transition-all"
            >
              <div className="flex flex-wrap justify-between items-start gap-4 pb-4 border-b border-charcoal-900/10">
                <div className="flex items-start gap-3.5">
                  <span className="text-3xl sm:text-4xl">{icon}</span>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-black text-charcoal-900">
                        Order #{o.id} · {o.crop_name}
                      </h3>
                      <span className="text-xs font-bold px-2 py-0.5 rounded bg-forest-50 text-forest-800 border border-forest-200">
                        {o.channel ? o.channel.toUpperCase() : 'B2C / Direct'}
                      </span>
                    </div>
                    <p className="text-xs text-charcoal-500 mt-0.5">
                      Placed on {new Date(o.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <p className="text-2xl font-black text-leaf-700 num">
                    ₹{gross.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </p>
                  <p className="text-xs text-charcoal-500 font-semibold">
                    {Number(o.quantity_kg).toLocaleString()} kg @ ₹{o.price_per_kg}/kg
                  </p>
                </div>
              </div>

              {/* Visual 5-step milestone timeline */}
              <div className="my-5 px-2">
                <OrderTimeline status={o.status} />
              </div>

              {/* Order breakdown footer */}
              <div className="mt-6 pt-4 border-t border-charcoal-900/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-4 text-charcoal-600">
                  <span>Logistics: <strong>₹{o.logistics_cost ?? 0}</strong></span>
                  <span>·</span>
                  <span>Platform Fee: <strong>₹{o.platform_fee ?? 0}</strong></span>
                  <span>·</span>
                  <span className="text-forest-900 font-bold">Estimated Net Payout: ₹{net.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
                </div>

                {canCancel && (
                  <button
                    onClick={() => cancel(o.id)}
                    className="text-red-600 hover:text-red-800 font-bold text-xs underline"
                  >
                    Cancel Order
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {!loading && sales.length === 0 && !error && (
          <div className="p-12 text-center bg-white rounded-2xl border border-charcoal-900/10">
            <p className="text-4xl mb-2">📋</p>
            <h3 className="font-bold text-charcoal-900">No orders placed yet</h3>
            <p className="text-xs text-charcoal-500 mt-1 max-w-sm mx-auto">
              Your direct consumer sales and accepted bulk B2B procurement dispatches will be tracked here in real-time.
            </p>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
