'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { api, clearToken, getUser, User } from '@/lib/api';
import { useCallback, useEffect, useRef, useState } from 'react';

const NAV: Record<string, { label: string; href: string }[]> = {
  farmer: [
    { label: 'Overview', href: '/dashboard/farmer' },
    { label: 'My Listings', href: '/dashboard/farmer/listings' },
    { label: 'Sales', href: '/dashboard/farmer/sales' },
    { label: 'AI Recommendation', href: '/dashboard/farmer/recommend' },
    { label: 'Market Opportunities', href: '/dashboard/farmer/market-opportunities' },
    { label: 'B2B Opportunities', href: '/dashboard/farmer/opportunities' },
    { label: 'Market Prices', href: '/dashboard/farmer/prices' },
    { label: 'Voice', href: '/dashboard/farmer/voice' },
  ],
  consumer: [
    { label: 'Browse', href: '/dashboard/consumer' },
    { label: 'Cart', href: '/dashboard/consumer/cart' },
    { label: 'My Orders', href: '/dashboard/consumer/orders' },
  ],
  b2b_buyer: [
    { label: 'Procurement', href: '/dashboard/b2b_buyer' },
    { label: 'Aggregate', href: '/dashboard/b2b_buyer/aggregate' },
  ],
  logistics: [
    { label: 'Shipments', href: '/dashboard/logistics' },
  ],
  admin: [
    { label: 'Dashboard', href: '/dashboard/admin' },
    { label: 'Users', href: '/dashboard/admin/users' },
    { label: 'AI Logs', href: '/dashboard/admin/recommendations' },
    { label: 'ML Models', href: '/dashboard/admin/ml' },
  ],
};

function NotificationBell() {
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
    <div className="px-2 pb-2">
      <button
        className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm hover:bg-kisan-800"
        onClick={() => setOpen((o) => !o)}
      >
        <span>Notifications</span>
        {unread > 0 && (
          <span className="bg-red-500 text-white text-xs font-bold rounded-full px-2 py-0.5">{unread}</span>
        )}
      </button>
      {open && (
        <div className="mt-1 bg-kisan-800 rounded-lg max-h-80 overflow-auto text-sm">
          {items.length === 0 && <p className="p-3 text-kisan-200">No notifications yet.</p>}
          {items.map((n) => (
            <div
              key={n.id}
              className={`p-3 border-b border-kisan-700 last:border-0 ${n.is_read ? 'opacity-60' : ''}`}
            >
              <div className="flex justify-between gap-2">
                <p className="font-medium">{n.title}</p>
                {!n.is_read && (
                  <button className="text-xs underline shrink-0" onClick={() => markRead(n.id)}>
                    mark read
                  </button>
                )}
              </div>
              {n.body && <p className="text-kisan-100 mt-0.5">{n.body}</p>}
              {n.link_path && (
                <Link href={n.link_path} className="text-xs text-green-300 underline" onClick={() => setOpen(false)}>
                  View
                </Link>
              )}
            </div>
          ))}
          {items.some((n) => !n.is_read) && (
            <button
              className="w-full p-2 text-xs text-kisan-200 hover:text-white"
              onClick={async () => { try { await api.markAllNotificationsRead(); } catch { /* ignore */ } load(); }}
            >
              Mark all as read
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

  useEffect(() => {
    const u = getUser();
    if (!u) {
      router.push('/login');
      return;
    }
    setUserState(u);
  }, [router]);

  if (!user) return <div className="p-8 text-center">Loading...</div>;

  const nav = NAV[user.role] || [];

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      <aside className="md:w-64 bg-kisan-900 text-white md:min-h-screen">
        <div className="p-4 border-b border-kisan-700">
          <Link href="/" className="font-bold text-lg">KISANLINK AI</Link>
          <p className="text-kisan-200 text-sm mt-1">{user.full_name}</p>
          <span className="badge bg-kisan-700 text-kisan-100 mt-2 capitalize">{user.role.replace('_', ' ')}</span>
        </div>
        <nav className="p-2">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`block px-3 py-2 rounded-lg text-sm mb-1 ${
                pathname === item.href ? 'bg-kisan-700' : 'hover:bg-kisan-800'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <NotificationBell />
        <div className="p-4 mt-auto">
          <button
            className="text-sm text-kisan-200 hover:text-white"
            onClick={() => { clearToken(); router.push('/login'); }}
          >
            Sign out
          </button>
        </div>
      </aside>
      <main className="flex-1 p-4 md:p-8 overflow-auto">{children}</main>
    </div>
  );
}
