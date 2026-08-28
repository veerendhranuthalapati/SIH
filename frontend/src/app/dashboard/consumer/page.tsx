'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api } from '@/lib/api';
import { addToCart } from '@/lib/cart';
import { useI18n } from '@/lib/i18n';
import Link from 'next/link';
import { useEffect, useState } from 'react';

export default function ConsumerDashboard() {
  const { t } = useI18n();
  const [listings, setListings] = useState<any[]>([]);
  const [crop, setCrop] = useState('');
  const [city, setCity] = useState('');
  const [quality, setQuality] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState('newest');
  const [cartCount, setCartCount] = useState(0);
  const [toast, setToast] = useState('');

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crop, city, quality, maxPrice, sort]);

  function refresh() {
    const params: Record<string, string> = { sort };
    if (crop) params.crop = crop;
    if (city) params.city = city;
    if (quality) params.quality = quality;
    if (maxPrice) params.max_price = maxPrice;
    api.listings(params).then(setListings).catch(() => {});
  }

  function handleAdd(l: any) {
    const result = addToCart({
      listingId: l.id,
      crop: l.crop_name,
      quantityKg: Math.min(10, l.quantity_kg),
      pricePerKg: l.price_per_kg || 25,
      farmerName: l.farmer_name,
      locationName: l.location_name,
    });
    setToast(result.ok ? t('addedToCart') : result.message);
    setTimeout(() => setToast(''), 2500);
  }

  return (
    <DashboardLayout>
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold">{t('browseProduceTitle')}</h1>
          <p className="text-gray-600 mt-1">{t('buyFromFarmers')}</p>
        </div>
        <Link href="/dashboard/consumer/cart" className="btn-secondary">
          {t('cartCount')} ({cartCount})
        </Link>
      </div>

      <div className="mt-4 card grid grid-cols-2 md:grid-cols-5 gap-3">
        <input className="input" placeholder={t('cropPh')} value={crop} onChange={(e) => setCrop(e.target.value)} />
        <input className="input" placeholder={t('locationPh')} value={city} onChange={(e) => setCity(e.target.value)} />
        <select className="input" value={quality} onChange={(e) => setQuality(e.target.value)}>
          <option value="">{t('anyGrade')}</option>
          <option value="A">{t('gradeA')}</option>
          <option value="B">{t('gradeB')}</option>
          <option value="C">{t('gradeC')}</option>
        </select>
        <input className="input" type="number" placeholder={t('maxPricePh')} value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} />
        <select className="input" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="newest">{t('newest')}</option>
          <option value="price_asc">{t('priceUp')}</option>
          <option value="price_desc">{t('priceDown')}</option>
          <option value="quantity_desc">{t('qtySort')}</option>
        </select>
      </div>

      {toast && (
        <div className="mt-4 bg-kisan-100 text-kisan-800 px-4 py-2 rounded-lg text-sm">{toast}</div>
      )}

      <div className="mt-6 grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {listings.map((l) => (
          <div key={l.id} className="card flex flex-col">
            <Link href={`/dashboard/consumer/listing/${l.id}`} className="hover:underline">
              <h3 className="font-semibold text-lg">{l.crop_name}</h3>
            </Link>
            <p className="text-sm text-gray-500">{l.farmer_name} · {l.location_name}</p>
            <p className="text-2xl font-bold text-kisan-700 mt-2">₹{l.price_per_kg || 25}/kg</p>
            <p className="text-sm text-gray-600">{l.quantity_kg} {t('kgAvailable2')} · {t('gradeWord')} {l.quality_grade}</p>
            <p className="text-xs text-gray-400 mt-1">
              {t('harvest2')}: {new Date(l.expected_harvest_date).toLocaleDateString()}
            </p>
            <div className="flex gap-2 mt-4">
              <button
                className="btn-primary flex-1"
                onClick={() =>
                  handleAdd(l)
                }
              >
                {t('addToCart')}
              </button>
              <Link href={`/dashboard/consumer/listing/${l.id}`} className="btn-secondary">
                {t('details')}
              </Link>
            </div>
          </div>
        ))}
      </div>
      {listings.length === 0 && <p className="mt-8 text-gray-500">{t('noProduceMatches')}</p>}
    </DashboardLayout>
  );
}
