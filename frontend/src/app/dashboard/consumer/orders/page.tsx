'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useEffect, useState } from 'react';

const STEPS = ['pending', 'confirmed', 'processing', 'pickup', 'in_transit', 'delivered'];

function statusIndex(status: string) {
  if (status === 'cancelled') return -1;
  if (status === 'pickup_scheduled') return STEPS.indexOf('pickup');
  return STEPS.indexOf(status);
}

export default function ConsumerOrdersPage() {
  const { t } = useI18n();
  const [orders, setOrders] = useState<any[]>([]);

  useEffect(() => {
    api.myOrders().then(setOrders).catch(() => {});
  }, []);

  const translateStatus = (status: string) => {
    switch (status) {
      case 'pending': return t('pending');
      case 'confirmed': return t('confirmed');
      case 'processing': return t('processing');
      case 'pickup':
      case 'pickup_scheduled': return t('pickup');
      case 'in_transit': return t('inTransit');
      case 'delivered': return t('delivered');
      case 'cancelled': return t('cancelled');
      default: return status.replace('_', ' ');
    }
  };

  return (
    <DashboardLayout>
      <h1 className="text-2xl font-bold">{t('myOrdersTitle')}</h1>
      <div className="mt-6 space-y-4">
        {orders.map((o) => {
          const idx = statusIndex(o.status);
          return (
            <div key={o.id} className="card">
              <div className="flex justify-between">
                <div>
                  <p className="font-semibold">{o.crop_name} — {o.quantity_kg} kg</p>
                  <p className="text-sm text-gray-500">{t('orderPrefix2')} #{o.id} · {new Date(o.created_at).toLocaleString()}</p>
                </div>
                <span className={`badge ${o.status === 'cancelled' ? 'bg-red-100 text-red-800' : 'bg-kisan-100 text-kisan-800'} capitalize`}>
                  {translateStatus(o.status)}
                </span>
              </div>

              {o.status !== 'cancelled' && (
                <div className="mt-4 flex items-center">
                  {STEPS.map((s, i) => (
                    <div key={s} className="flex items-center flex-1 last:flex-none">
                      <div className="flex flex-col items-center">
                        <div
                          className={`w-4 h-4 rounded-full ${
                            i <= idx ? 'bg-kisan-600' : 'bg-gray-200'
                          }`}
                        />
                        <span className={`text-[10px] mt-1 capitalize ${i <= idx ? 'text-kisan-700 font-medium' : 'text-gray-400'}`}>
                          {translateStatus(s)}
                        </span>
                      </div>
                      {i < STEPS.length - 1 && (
                        <div className={`flex-1 h-0.5 mx-1 mb-4 ${i < idx ? 'bg-kisan-600' : 'bg-gray-200'}`} />
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
                <div><span className="text-gray-500">{t('price')}</span><p>₹{o.price_per_kg}/kg</p></div>
                <div><span className="text-gray-500">{t('logistics2')}</span><p>₹{o.logistics_cost}</p></div>
                <div><span className="text-gray-500">{t('platformFee')}</span><p>₹{o.platform_fee}</p></div>
                <div><span className="text-gray-500">{t('total2')}</span><p className="font-semibold">₹{o.total_amount}</p></div>
              </div>
            </div>
          );
        })}
        {orders.length === 0 && <p className="text-gray-500">{t('noOrders')}</p>}
      </div>
    </DashboardLayout>
  );
}
