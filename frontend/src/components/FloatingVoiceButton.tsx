'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { getUser } from '@/lib/api';

export function FloatingVoiceButton() {
  const { t } = useI18n();
  const pathname = usePathname();
  const user = getUser();

  // Show only for farmer or on farmer dashboard paths, and not when already on the voice page
  if (pathname === '/dashboard/farmer/voice') return null;
  if (user && user.role !== 'farmer' && !pathname.includes('/farmer')) return null;

  return (
    <div className="fixed bottom-6 right-6 z-40 animate-rise">
      <Link
        href="/dashboard/farmer/voice"
        className="group flex items-center gap-2.5 bg-forest-900 hover:bg-forest-800 text-gold-300 font-semibold px-4 py-3 rounded-full shadow-[0_10px_30px_rgba(6,23,17,0.45)] border border-gold-400/40 hover:border-gold-300 transition-all active:scale-95"
        aria-label={t('askFarmFlow')}
      >
        <span className="grid place-items-center w-8 h-8 rounded-full bg-gold-400 text-forest-950 font-black text-sm group-hover:scale-110 transition-transform">
          🎙
        </span>
        <span className="text-sm tracking-tight text-white pr-1">
          {t('askFarmFlow')}
        </span>
      </Link>
    </div>
  );
}
