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
    { label: t('myListings') || 'Produce', href: '/dashboard/farmer/listings', icon: '📦' },
    { label: t('navMarketIntel') || 'Best Market', href: '/dashboard/farmer/market-opportunities', icon: '📍' },
    { label: t('b2bOpportunities') || 'Buyers', href: '/dashboard/farmer/opportunities', icon: '🤝' },
    { label: t('myOrders') || 'Orders', href: '/dashboard/farmer/sales', icon: '📋' },
    { label: t('askFarmFlow') || 'Ask AI', href: '/dashboard/farmer/voice', icon: '🎙' },
  ];

  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-forest-950/95 backdrop-blur-md border-t border-white/10 px-2 py-1.5 shadow-[0_-10px_25px_rgba(0,0,0,0.3)]"
    >
      <div className="flex items-center justify-around max-w-md mx-auto">
        {items.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg transition-all min-w-[52px] ${
                active
                  ? 'text-gold-300 font-bold scale-105'
                  : 'text-rice-200/70 hover:text-white'
              }`}
            >
              <span className="text-lg leading-none mb-0.5">{item.icon}</span>
              <span className="text-[10px] tracking-tight truncate max-w-[60px] text-center">
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
