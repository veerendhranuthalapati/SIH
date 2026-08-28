'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api } from '@/lib/api';
import { clearCart, getCart, removeFromCart, updateCartLine } from '@/lib/cart';
import { useI18n } from '@/lib/i18n';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

export default function CartPage() {
  const router = useRouter();
  const { t } = useI18n();
  const [lines, setLines] = useState<any[]>([]);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setLines(getCart());
  }, []);

  const subtotal = lines.reduce((s, l) => s + l.quantityKg * l.pricePerKg, 0);

  async function checkout() {
    setPlacing(true);
    setError('');
    try {
      for (const line of lines) {
        await api.createOrder({
          listing_id: line.listingId,
          quantity_kg: line.quantityKg,
          delivery_type: 'delivery',
          destination_address: 'Bengaluru, Karnataka',
        });
      }
      clearCart();
      router.push('/dashboard/consumer/orders');
    } catch (e: any) {
      setError(e.message);
      setPlacing(false);
    }
  }

  return (
    <DashboardLayout>
      <h1 className="text-2xl font-bold">{t('cartTitle')}</h1>

      {lines.length === 0 ? (
        <div className="mt-6 card text-gray-500">
          {t('cartEmpty')} <Link href="/dashboard/consumer" className="text-kisan-600 hover:underline">{t('browseProduce2')} →</Link>
        </div>
      ) : (
        <>
          <div className="mt-6 space-y-3">
            {lines.map((l) => (
              <div key={l.listingId} className="card flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-medium">{l.crop} — {l.farmerName}</p>
                  <p className="text-sm text-gray-500">{l.locationName} · ₹{l.pricePerKg}/kg</p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    className="input w-24"
                    type="number"
                    min={1}
                    value={l.quantityKg}
                    onChange={(e) => {
                      updateCartLine(l.listingId, Math.max(1, Number(e.target.value)));
                      setLines(getCart());
                    }}
                  />
                  <span className="text-sm text-gray-600 w-20">kg · ₹{(l.quantityKg * l.pricePerKg).toFixed(0)}</span>
                  <button
                    className="text-red-500 text-sm hover:underline"
                    onClick={() => { removeFromCart(l.listingId); setLines(getCart()); }}
                  >
                    {t('remove')}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 card">
            <div className="flex justify-between text-lg font-semibold">
              <span>{t('subtotal')}</span>
              <span>₹{subtotal.toFixed(2)}</span>
            </div>
            <p className="text-sm text-gray-500 mt-1">{t('logisticsFeesCheckout')}</p>
            {error && <p className="text-red-600 text-sm mt-2">{error}</p>}
            <button className="btn-primary mt-4 w-full" onClick={checkout} disabled={placing}>
              {placing ? t('placingOrders') : `${t('placeOrders')} (${lines.length})`}
            </button>
          </div>
        </>
      )}
    </DashboardLayout>
  );
}
