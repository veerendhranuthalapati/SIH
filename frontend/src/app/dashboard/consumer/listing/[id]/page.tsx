'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api } from '@/lib/api';
import { addToCart } from '@/lib/cart';
import { useI18n } from '@/lib/i18n';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

export default function ListingDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { t } = useI18n();
  const [listing, setListing] = useState<any>(null);
  const [farmer, setFarmer] = useState<any>(null);
  const [qty, setQty] = useState(10);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!params?.id) return;
    api.listingDetail(Number(params.id)).then((l) => {
      setListing(l);
      const avail = Number(l.available_quantity_kg ?? l.quantity_kg ?? 0);
      setQty(Math.max(1, Math.min(10, avail)));
      if (l.farmer_id) api.farmerProfile(l.farmer_id).then(setFarmer).catch(() => {});
    }).catch((e) => setError(e.message));
  }, [params?.id]);

  const available = Number(listing?.available_quantity_kg ?? listing?.quantity_kg ?? 0);
  const outOfStock = available <= 0;

  function handleAdd() {
    if (!listing || outOfStock) return;
    const result = addToCart({
      listingId: listing.id,
      crop: listing.crop_name,
      quantityKg: qty,
      pricePerKg: listing.price_per_kg || 25,
      farmerName: listing.farmer_name,
      locationName: listing.location_name,
    });
    if (result.ok) router.push('/dashboard/consumer/cart');
    else setError(result.message);
  }

  async function handleBuyNow() {
    if (!listing) return;
    try {
      await api.createOrder({
        listing_id: listing.id,
        quantity_kg: qty,
        delivery_type: 'delivery',
        destination_address: 'Bengaluru, Karnataka',
      });
      router.push('/dashboard/consumer/orders');
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <DashboardLayout>
      {!listing && !error && <p className="text-gray-500">{t('loading')}</p>}
      {error && <p className="text-red-600">{error}</p>}
      {listing && (
        <div className="grid md:grid-cols-3 gap-6">
          <div className="md:col-span-2 space-y-4">
            <div className="card">
              <h1 className="text-2xl font-bold">{listing.crop_name}</h1>
              <p className="text-gray-500 mt-1">{t('gradeWord')} {listing.quality_grade} · {t('harvestWord')} {new Date(listing.expected_harvest_date).toLocaleDateString()}</p>
              <p className="text-3xl font-bold text-kisan-700 mt-4">₹{listing.price_per_kg || 25}/kg</p>
              {outOfStock ? (
                <p className="text-red-600 font-medium mt-1">{t('outOfStock')}</p>
              ) : (
                <p className="text-gray-600">{available} {t('kgAvailable2')}</p>
              )}
              {listing.description && <p className="mt-4 text-gray-700">{listing.description}</p>}
            </div>

            <div className="card">
              <h2 className="font-semibold mb-3">{t('order2')}</h2>
              <div className="flex items-center gap-3">
                <label className="text-sm text-gray-600">{t('quantityKgLabel')}</label>
                <input
                  className="input w-32"
                  type="number"
                  min={1}
                  max={Math.max(1, available)}
                  disabled={outOfStock}
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, Math.min(Math.max(1, available), Number(e.target.value))))}
                />
                <span className="text-gray-600">= ₹{(qty * (listing.price_per_kg || 25)).toFixed(2)}</span>
              </div>
              <div className="flex gap-3 mt-4">
                <button className="btn-primary disabled:opacity-40" onClick={handleBuyNow} disabled={outOfStock}>{t('buyNow')}</button>
                <button className="btn-secondary disabled:opacity-40" onClick={handleAdd} disabled={outOfStock}>{t('addToCart')}</button>
              </div>
            </div>
          </div>

          <div className="card h-fit">
            <h2 className="font-semibold">{t('aboutFarmer')}</h2>
            {farmer ? (
              <div className="mt-3 space-y-2 text-sm">
                <p className="font-medium text-lg">{farmer.full_name}</p>
                {farmer.is_verified && <span className="badge bg-kisan-100 text-kisan-800">✓ {t('verifiedFarmer')}</span>}
                <p className="text-gray-600">{farmer.farm_name}</p>
                <p className="text-gray-500">{farmer.location_name} ({farmer.district}, {farmer.state})</p>
                <p className="text-gray-500">{t('memberSince')} {new Date(farmer.member_since).toLocaleDateString()}</p>
                <p className="text-gray-500">{farmer.active_listings} {t('activeListings')}</p>
              </div>
            ) : (
              <p className="text-sm text-gray-400 mt-2">{listing.farmer_name} · {listing.location_name}</p>
            )}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
