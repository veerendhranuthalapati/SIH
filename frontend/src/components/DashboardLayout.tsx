'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { api, clearToken, getUser, setUser, User } from '@/lib/api';
import { LanguageSelector, useI18n } from '@/lib/i18n';
import { FloatingVoiceButton } from '@/components/FloatingVoiceButton';
import { BottomNav } from '@/components/BottomNav';
import { useCallback, useEffect, useRef, useState } from 'react';

type NavItem = { label: string; href: string; icon?: string };

const ROLE_LABEL_KEYS: Record<string, string> = {
  farmer: 'roleFarmer',
  consumer: 'roleConsumer',
  b2b_buyer: 'roleBusinessBuyer',
  logistics: 'roleLogistics',
  admin: 'ADMIN',
};

const NAV: Record<string, { group: string; items: NavItem[] }[]> = {
  farmer: [
    {
      group: 'navDecide',
      items: [
        { label: 'navCockpit', href: '/dashboard/farmer', icon: '🌾' },
        { label: 'myListings', href: '/dashboard/farmer/listings', icon: '📦' },
        { label: 'navMarketIntel', href: '/dashboard/farmer/market-opportunities', icon: '📍' },
        { label: 'b2bOpportunities', href: '/dashboard/farmer/opportunities', icon: '🤝' },
        { label: 'myOrders', href: '/dashboard/farmer/sales', icon: '📋' },
        { label: 'askFarmFlow', href: '/dashboard/farmer/voice', icon: '🎙' },
      ],
    },
  ],
  consumer: [
    {
      group: 'navSell',
      items: [
        { label: 'browseProduce', href: '/dashboard/consumer', icon: '🛒' },
        { label: 'cart', href: '/dashboard/consumer/cart', icon: '🛍️' },
        { label: 'myOrders', href: '/dashboard/consumer/orders', icon: '📦' },
      ],
    },
  ],
  b2b_buyer: [
    {
      group: 'navDecide',
      items: [
        { label: 'opsCenterB2B', href: '/dashboard/b2b_buyer', icon: '📊' },
        { label: 'aggregation', href: '/dashboard/b2b_buyer/aggregate', icon: '🚜' },
      ],
    },
  ],
  logistics: [
    {
      group: 'navFulfil',
      items: [
        { label: 'fulfilment', href: '/dashboard/logistics', icon: '🚚' },
      ],
    },
  ],
  admin: [
    {
      group: 'navOperate',
      items: [
        { label: 'opsCenter', href: '/dashboard/admin', icon: '⚙️' },
        { label: 'users', href: '/dashboard/admin/users', icon: '👥' },
        { label: 'aiLogs', href: '/dashboard/admin/recommendations', icon: '🧠' },
        { label: 'mlModels', href: '/dashboard/admin/ml', icon: '📈' },
      ],
    },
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
    <div className="relative px-3 pb-2 mt-auto border-t border-white/10 pt-3">
      <button
        className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium text-rice-200 hover:bg-white/5 transition-colors"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <span className="flex items-center gap-2">
          <span>🔔</span>
          <span>{t('notifications')}</span>
        </span>
        {unread > 0 && (
          <span className="bg-gold-400 text-charcoal-900 text-[11px] font-black rounded-full px-2 py-0.5 min-w-5 text-center">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div className="mt-1 bg-forest-950 border border-white/15 rounded-xl max-h-80 overflow-auto text-sm shadow-lift z-50">
          {items.length === 0 && <p className="p-3 text-rice-200/60 text-xs">{t('noNotifications')}</p>}
          {items.map((n) => (
            <div
              key={n.id}
              className={`p-3 border-b border-white/[0.06] last:border-0 ${n.is_read ? 'opacity-55' : ''}`}
            >
              <div className="flex justify-between gap-2">
                <p className="font-semibold text-rice-50 text-xs">{n.title}</p>
                {!n.is_read && (
                  <button className="text-[11px] underline shrink-0 text-gold-300" onClick={() => markRead(n.id)}>
                    {t('markRead')}
                  </button>
                )}
              </div>
              {n.body && <p className="text-rice-200/70 text-xs mt-0.5 leading-relaxed">{n.body}</p>}
              {n.link_path && (
                <Link href={n.link_path} className="text-xs text-leaf-300 underline mt-1 inline-block" onClick={() => setOpen(false)}>
                  {t('view')} →
                </Link>
              )}
            </div>
          ))}
          {items.some((n) => !n.is_read) && (
            <button
              className="w-full p-2 text-xs font-medium text-gold-300 hover:text-gold-200 bg-white/5 text-center"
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

  if (!user) return <div className="p-8 text-center text-charcoal-500 font-medium">{t('loading')}</div>;

  const nav = NAV[user.role] || [];

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#f8f6f0]">
      {/* Desktop & Tablet Sidebar */}
      <aside className="hidden md:flex md:w-64 md:min-h-screen bg-forest-950 md:sticky md:top-0 md:h-screen flex-col border-r border-forest-900/50 shadow-hero">
        <div className="px-5 pt-6 pb-4">
          <Link href="/" className="flex items-center gap-3 group">
            <span className="grid place-items-center w-9 h-9 rounded-xl bg-gradient-to-br from-gold-400 to-amber-500 text-forest-950 font-black text-lg shadow-md group-hover:scale-105 transition-transform">
              🌾
            </span>
            <div>
              <span className="block font-black tracking-tight text-rice-50 text-lg leading-none">
                FARM FLOW
              </span>
              <span className="block text-[9px] uppercase tracking-[0.20em] text-gold-300/80 font-bold mt-1">
                Decision & Fulfilment
              </span>
            </div>
          </Link>

          {/* User profile capsule */}
          <div className="mt-5 p-3 rounded-xl bg-forest-900/60 border border-white/10 flex items-center gap-3">
            <span className="grid place-items-center w-8 h-8 rounded-full bg-forest-700 text-gold-300 text-xs font-black uppercase border border-gold-400/30">
              {user.full_name.slice(0, 2)}
            </span>
            <div className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-rice-100 leading-tight truncate">
                {user.full_name}
              </span>
              <span className="block text-[11px] font-medium capitalize text-leaf-300/90 mt-0.5">
                {ROLE_LABEL_KEYS[user.role] === 'ADMIN' ? 'Administrator' : t(ROLE_LABEL_KEYS[user.role] || user.role)}
              </span>
            </div>
          </div>

          {/* Language Selector */}
          <div className="mt-3">
            <LanguageSelector />
          </div>
        </div>

        {/* Sidebar Nav Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-1" aria-label="Primary">
          {nav.map((section) => (
            <div key={section.group} className="mt-3 first:mt-0">
              <p className="px-3 mb-1.5 text-[10px] font-black uppercase tracking-[0.2em] text-rice-200/40">
                {t(section.group as never)}
              </p>
              {section.items.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                      active
                        ? 'bg-gold-400 text-forest-950 font-bold shadow-md shadow-gold-400/20'
                        : 'text-rice-200/80 hover:bg-white/8 hover:text-white'
                    }`}
                  >
                    {item.icon && <span className="text-base">{item.icon}</span>}
                    <span className="truncate">{t(item.label as never) || item.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <NotificationBell />

        {/* Sign Out */}
        <div className="px-5 py-4 border-t border-white/10">
          <button
            className="flex items-center gap-2 text-xs font-semibold text-rice-200/70 hover:text-red-300 transition-colors w-full text-left"
            onClick={() => { clearToken(); router.push('/login'); }}
          >
            <span>🚪</span>
            <span>{t('signOut')}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Header Bar */}
      <header className="md:hidden sticky top-0 z-30 bg-forest-950 border-b border-white/10 px-4 py-3 flex items-center justify-between shadow-md">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid place-items-center w-8 h-8 rounded-lg bg-gold-400 text-forest-950 font-black text-sm">
            🌾
          </span>
          <span className="font-black tracking-tight text-rice-50 text-base">
            FARM FLOW
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <LanguageSelector />
        </div>
      </header>

      {/* Main Content Area with mobile bottom padding */}
      <main className="flex-1 p-4 md:p-8 pb-24 md:pb-10 overflow-x-hidden max-w-6xl w-full mx-auto relative">
        {children}
        <FloatingVoiceButton />
      </main>

      {/* Mobile Bottom Navigation */}
      <BottomNav />
    </div>
  );
}
