'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useEffect, useState } from 'react';

export default function PricesPage() {
  const { t } = useI18n();
  const [prices, setPrices] = useState<any[]>([]);

  useEffect(() => {
    api.prices('Tomato').then(setPrices).catch(() => {});
  }, []);

  const byCity = prices.reduce((acc: Record<string, any[]>, p) => {
    (acc[p.market_city] = acc[p.market_city] || []).push(p);
    return acc;
  }, {});

  return (
    <DashboardLayout>
      <h1 className="text-2xl font-bold">{t('regionalMarketPrices')}</h1>
      <p className="text-gray-600 mt-1">{t('tomatoPricesDesc')}</p>

      <div className="mt-6 grid md:grid-cols-2 gap-4">
        {Object.entries(byCity).map(([city, cityPrices]) => {
          const latest = cityPrices[0];
          return (
            <div key={city} className="card">
              <h3 className="font-semibold text-lg">{city}</h3>
              <p className="text-gray-500 text-sm">{latest?.market_name}</p>
              <p className="text-3xl font-bold text-kisan-700 mt-2">₹{latest?.price_per_kg}/kg</p>
              <p className="text-sm text-gray-500 mt-1">
                {t('arrivals')}: {latest?.arrivals_tons} tons · {new Date(latest?.recorded_date).toLocaleDateString()}
              </p>
            </div>
          );
        })}
      </div>

      {prices.length === 0 && (
        <div className="card mt-6 text-gray-500">{t('loadingPrices')}</div>
      )}
    </DashboardLayout>
  );
}
