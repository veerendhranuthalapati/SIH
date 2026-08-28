'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { getUser } from '@/lib/api';

export function BottomNav() {
  const pathname = usePathname();
  const { t } = useI18n();
  const user = getUser();

  if (!user || user.role !== 'farmer') return null;

  const items = [
    { label: t('navCockpit') || 'Home', href: '/dashboard/farmer', icon: '🌾' },
    { label: t('navMarketIntel') || 'Markets', href: '/dashboard/farmer/market-opportunities', icon: '📍' },
    { label: t('myListings') || 'Produce', href: '/dashboard/farmer/listings', icon: '📦' },
    { label: t('b2bOpportunities') || 'Buyers', href: '/dashboard/farmer/opportunities', icon: '🤝' },
    { label: t('myOrders') || 'Orders', href: '/dashboard/farmer/sales', icon: '📋' },
  ];

  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-3 left-4 right-4 z-40 bg-stone-900/90 backdrop-blur-xl border border-white/15 px-3 py-2 rounded-2xl shadow-[0_12px_40px_rgba(0,0,0,0.35)]"
    >
      <div className="flex items-center justify-between max-w-sm mx-auto">
        {items.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all ${
                active
                  ? 'bg-emerald-600/80 text-white font-bold shadow-sm scale-105'
                  : 'text-stone-300 hover:text-white'
              }`}
            >
              <span className="text-lg leading-none mb-0.5">{item.icon}</span>
              <span className="text-[10px] tracking-tight truncate max-w-[55px] text-center">
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
