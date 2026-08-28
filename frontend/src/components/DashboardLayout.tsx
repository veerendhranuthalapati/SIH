'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { api, clearToken, getUser, setUser, User } from '@/lib/api';
import { LanguageSelector, useI18n, type Lang } from '@/lib/i18n';
import { useCallback, useEffect, useRef, useState } from 'react';

type NavItem = { label: string; href: string };

const ROLE_LABEL_KEYS: Record<string, string> = {
  farmer: 'roleFarmer',
  consumer: 'roleConsumer',
  b2b_buyer: 'roleBusinessBuyer',
  logistics: 'roleLogistics',
  admin: 'ADMIN',
};

const NAV: Record<string, { group: string; items: NavItem[] }[]> = {
  farmer: [
    { group: 'navDecide', items: [
      { label: 'navCockpit', href: '/dashboard/farmer' },
      { label: 'navMarketIntel', href: '/dashboard/farmer/market-opportunities' },
      { label: 'navRecommendation', href: '/dashboard/farmer/recommend' },
      { label: 'navPrices', href: '/dashboard/farmer/prices' },
    ]},
    { group: 'navSell', items: [
      { label: 'myListings', href: '/dashboard/farmer/listings' },
      { label: 'b2cSales', href: '/dashboard/farmer/sales' },
      { label: 'b2bOpportunities', href: '/dashboard/farmer/opportunities' },
    ]},
    { group: 'navAssist', items: [
      { label: 'voiceAssistant', href: '/dashboard/farmer/voice' },
    ]},
  ],
  consumer: [
    { group: 'navSell', items: [
      { label: 'browseProduce', href: '/dashboard/consumer' },
      { label: 'cart', href: '/dashboard/consumer/cart' },
      { label: 'myOrders', href: '/dashboard/consumer/orders' },
    ]},
  ],
  b2b_buyer: [
    { group: 'navDecide', items: [
      { label: 'opsCenterB2B', href: '/dashboard/b2b_buyer' },
      { label: 'aggregation', href: '/dashboard/b2b_buyer/aggregate' },
    ]},
  ],
  logistics: [
    { group: 'navFulfil', items: [
      { label: 'fulfilment', href: '/dashboard/logistics' },
    ]},
  ],
  admin: [
    { group: 'navOperate', items: [
      { label: 'opsCenter', href: '/dashboard/admin' },
      { label: 'users', href: '/dashboard/admin/users' },
      { label: 'aiLogs', href: '/dashboard/admin/recommendations' },
      { label: 'mlModels', href: '/dashboard/admin/ml' },
    ]},
  ],
};

function NotificationBell() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<any[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(() => {
    api.notifications()
      .then((d) => { setUnread(d.unread); setItems(d.items); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
    timer.current = setInterval(load, 30000);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [load]);

  async function markRead(id: number) {
    try { await api.markNotificationRead(id); } catch { /* ignore */ }
    load();
  }

  return (
    <div className="px-3 pb-2 mt-4 border-t border-white/10 pt-3">
      <button
        className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium text-rice-200 hover:bg-white/5"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <span>{t('notifications')}</span>
        {unread > 0 && (
          <span className="bg-gold-400 text-charcoal-900 text-[11px] font-bold rounded-full px-1.5 min-w-5">{unread}</span>
        )}
      </button>
      {open && (
        <div className="mt-1 bg-forest-800 border border-white/10 rounded-lg max-h-80 overflow-auto text-sm shadow-lift">
          {items.length === 0 && <p className="p-3 text-rice-200/60">{t('noNotifications')}</p>}
          {items.map((n) => (
            <div
              key={n.id}
              className={`p-3 border-b border-white/[0.06] last:border-0 ${n.is_read ? 'opacity-55' : ''}`}
            >
              <div className="flex justify-between gap-2">
                <p className="font-semibold text-rice-50">{n.title}</p>
                {!n.is_read && (
                  <button className="text-xs underline shrink-0 text-gold-300" onClick={() => markRead(n.id)}>
                    {t('markRead')}
                  </button>
                )}
              </div>
              {n.body && <p className="text-rice-200/70 mt-0.5">{n.body}</p>}
              {n.link_path && (
                <Link href={n.link_path} className="text-xs text-leaf-300 underline" onClick={() => setOpen(false)}>
                  {t('view')}
                </Link>
              )}
            </div>
          ))}
          {items.some((n) => !n.is_read) && (
            <button
              className="w-full p-2.5 text-xs text-rice-200/70 hover:text-white"
              onClick={async () => { try { await api.markAllNotificationsRead(); } catch { /* ignore */ } load(); }}
            >
              {t('markAllRead')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUserState] = useState<User | null>(null);
  const { t, lang } = useI18n();

  useEffect(() => {
    const u = getUser();
    if (!u) {
      router.push('/login');
      return;
    }
    setUserState(u);
  }, [router]);

  useEffect(() => {
    if (!user) return;
    const u = getUser();
    if (!u) return;
    const refreshed: User = { ...u, preferred_language: lang };
    setUser(refreshed);
    api.setLanguage(lang).catch(() => {});
  }, [lang, user]);

  if (!user) return <div className="p-8 text-center text-charcoal-500">{t('loading')}</div>;

  const nav = NAV[user.role] || [];

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      <aside className="md:w-60 md:min-h-screen bg-forest-900 md:sticky md:top-0 md:h-screen flex flex-col">
        <div className="px-5 pt-5 pb-4">
          <Link href="/" className="flex items-center gap-2.5 group">
            <span className="grid place-items-center w-8 h-8 rounded-md bg-gold-400 text-forest-900 font-black">K</span>
            <span>
              <span className="block font-bold tracking-tight text-rice-50 leading-none">KISANLINK</span>
              <span className="block text-[10px] uppercase tracking-[0.22em] text-leaf-300/80 mt-1">{t('decisionIntelligence')}</span>
            </span>
          </Link>
          <div className="mt-4 flex items-center gap-2.5">
            <span className="grid place-items-center w-8 h-8 rounded-full bg-forest-700 text-rice-100 text-xs font-bold uppercase">
              {user.full_name.slice(0, 2)}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-rice-100 leading-tight truncate">{user.full_name}</span>
              <span className="block text-[11px] capitalize text-leaf-300/90">
                {ROLE_LABEL_KEYS[user.role] === 'ADMIN' ? 'Admin' : t(ROLE_LABEL_KEYS[user.role] || user.role)}
              </span>
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <LanguageSelector />
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-2" aria-label="Primary">
          {nav.map((section) => (
            <div key={section.group} className="mt-4 first:mt-1">
              <p className="px-3 mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-rice-200/40">
                {t(section.group as never)}
              </p>
              {section.items.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`block px-3 py-2 rounded-lg text-sm mb-0.5 transition-colors ${
                      active
                        ? 'bg-forest-600/60 text-white font-semibold shadow-[inset_2px_0_0_0_theme(colors.gold.400)]'
                        : 'text-rice-200/85 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    {t(item.label as never)}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <NotificationBell />

        <div className="px-5 py-4 border-t border-white/10">
          <button
            className="text-sm text-rice-200/70 hover:text-white transition-colors"
            onClick={() => { clearToken(); router.push('/login'); }}
          >
            {t('signOut')}
          </button>
        </div>
      </aside>

      <main className="flex-1 p-4 md:p-8 overflow-x-hidden max-w-shell w-full mx-auto">{children}</main>
    </div>
  );
}
