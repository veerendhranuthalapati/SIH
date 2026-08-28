'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { login } from '@/lib/api';
import { FarmLandscape } from '@/components/FieldScene';
import { LanguageSelector, useI18n } from '@/lib/i18n';

const DEMO_ACCOUNTS = [
  { email: 'ravi@kisanlink.demo', roleKey: 'roleFarmer', password: 'demo123' },
  { email: 'consumer@kisanlink.demo', roleKey: 'roleConsumer', password: 'demo123' },
  { email: 'buyer@kisanlink.demo', roleKey: 'roleBusinessBuyer', password: 'demo123' },
  { email: 'logistics@kisanlink.demo', roleKey: 'roleLogistics', password: 'demo123' },
  { email: 'admin@kisanlink.demo', roleKey: 'ADMIN', password: 'demo123' },
];

const KNOW_LINE_KEYS = ['knowWhat', 'knowWhere', 'knowWhen', 'knowWho', 'knowHow'] as const;

const VALUE_POINT_KEYS: { titleKey: string; descKey: string }[] = [
  { titleKey: 'demoNet', descKey: 'demoNetDesc' },
  { titleKey: 'demoB2B', descKey: 'demoB2BDesc' },
  { titleKey: 'demoLogistics', descKey: 'demoLogisticsDesc' },
  { titleKey: 'demoAi', descKey: 'demoAiDesc' },
];

export default function LoginPage() {
  const router = useRouter();
  const { t } = useI18n();
  const [email, setEmail] = useState('ravi@kisanlink.demo');
  const [password, setPassword] = useState('demo123');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const user = await login(email, password);
      router.push(`/dashboard/${user.role}`);
    } catch {
      setError(t('loginFailed'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen bg-forest-950">
      {/* Full-viewport cinematic landscape */}
      <div className="fixed inset-0" aria-hidden="true">
        <FarmLandscape className="absolute inset-0 w-full h-full" />
      </div>

      <div className="relative min-h-screen lg:grid lg:grid-cols-[1.55fr_1fr] xl:grid-cols-[1.7fr_1fr]">
        {/* ---------------------------------------------------------- */}
        {/* Hero — visual + narrative                                   */}
        {/* ---------------------------------------------------------- */}
        <section className="relative flex flex-col px-6 sm:px-10 xl:px-16 pt-8 pb-10 min-h-[58vh] lg:min-h-screen">
          {/* Forest scrim, strongest center-left where text sits */}
          <div
            className="absolute inset-0 -mx-6 sm:-mx-10 xl:-mx-16 pointer-events-none"
            aria-hidden="true"
            style={{
              background:
                'linear-gradient(100deg, rgba(6,23,17,0.88) 0%, rgba(6,23,17,0.78) 34%, rgba(6,23,17,0.42) 62%, rgba(6,23,17,0.05) 88%)',
            }}
          />

          <header className="relative flex items-center gap-3">
            <span className="grid place-items-center w-10 h-10 rounded-lg bg-gold-400 text-forest-900 font-black text-lg shadow-lift">K</span>
            <span className="font-bold tracking-tight text-white text-lg">KISANLINK AI</span>
          </header>

          <div className="relative my-auto max-w-2xl py-12 animate-rise">
            <h1 className="text-5xl sm:text-6xl xl:text-7xl font-black tracking-tight leading-[0.98] text-white">
              KISANLINK AI
            </h1>
            <p className="mt-4 text-lg sm:text-xl font-medium text-rice-200/90 max-w-xl">
              AI-powered farm-to-market decision intelligence.
            </p>

            <div className="mt-9 space-y-1.5">
              {KNOW_LINE_KEYS.map((key) => (
                <p key={key} className="text-xl sm:text-2xl font-semibold tracking-tight text-rice-100/95">
                  {t(key)}
                </p>
              ))}
            </div>

            <dl className="mt-11 grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-5 border-t border-white/15 pt-7 max-w-xl">
              {VALUE_POINT_KEYS.map((v) => (
                <div key={v.titleKey}>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.18em] text-rice-100">{t(v.titleKey)}</dt>
                  <dd className="mt-1 text-sm text-rice-200/75 leading-snug">{t(v.descKey)}</dd>
                </div>
              ))}
            </dl>
          </div>

          <footer className="relative mt-auto hidden lg:block">
            <p className="text-sm text-rice-200/60 italic">{t('maxNetQuote')}</p>
          </footer>
        </section>

        {/* ---------------------------------------------------------- */}
        {/* Login panel                                                 */}
        {/* ---------------------------------------------------------- */}
        <section
          className="relative flex items-center justify-center px-4 py-10 sm:px-8
                     bg-rice-50/95 lg:bg-transparent"
        >
          <div className="w-full max-w-md">
            <div className="lg:bg-white/85 lg:backdrop-blur-md lg:border lg:border-white/60 lg:shadow-[0_30px_70px_-30px_rgba(6,23,17,0.65)] rounded-xl p-7 sm:p-9">
              <div className="flex items-center justify-between mb-2 gap-3">
                <h2 className="text-2xl font-bold tracking-tight text-charcoal-900">{t('signIn')}</h2>
                <LanguageSelector className="[&_select]:text-charcoal-700 [&_select]:border-charcoal-900/20" />
              </div>
              <p className="text-sm text-charcoal-500 mb-4">{t('continueToWorkspace')}</p>

              {!loading && error && (
                <p className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2.5" role="alert">
                  {error}
                </p>
              )}

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="block text-sm font-semibold text-charcoal-700 mb-1.5">
                    {t('email')}
                  </label>
                  <input
                    id="login-email"
                    className="input"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="login-password" className="block text-sm font-semibold text-charcoal-700 mb-1.5">
                    {t('password')}
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      className="input pr-16"
                      type={showPw ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      className="absolute inset-y-0 right-0 px-3 text-xs font-semibold text-forest-600 hover:text-forest-800"
                      onClick={() => setShowPw((s) => !s)}
                      aria-label={showPw ? t('hidePassword') : t('showPassword')}
                    >
                      {showPw ? t('hidePassword') : t('showPassword')}
                    </button>
                  </div>
                </div>
                <button type="submit" className="btn-primary w-full !py-3 text-base" disabled={loading}>
                  {loading ? t('signingIn') : t('signIn')}
                </button>
              </form>

              {/* Demo access — secondary to the primary action */}
              <details className="group mt-6">
                <summary className="cursor-pointer select-none list-none flex items-center justify-between text-sm font-semibold text-charcoal-500 hover:text-charcoal-700 transition-colors">
                  {t('demoAccounts')}
                  <span className="text-xs font-medium text-charcoal-400 group-open:hidden">{t('show')}</span>
                  <span className="hidden text-xs font-medium text-charcoal-400 group-open:inline">{t('hide')}</span>
                </summary>
                <p className="mt-2.5 text-xs text-charcoal-400">{t('demoBuild')}</p>
                <div className="mt-2 space-y-1.5">
                  {DEMO_ACCOUNTS.map((a) => (
                    <button
                      key={a.email}
                      type="button"
                      className="w-full text-left text-sm rounded-lg border border-charcoal-900/10 bg-white hover:border-forest-400 hover:bg-forest-50/60 transition-colors px-3 py-2 flex items-baseline justify-between gap-2"
                      onClick={() => { setEmail(a.email); setPassword(a.password); }}
                    >
                      <span className="font-semibold text-charcoal-700">{a.roleKey === 'ADMIN' ? 'Admin' : t(a.roleKey)}</span>
                      <span className="text-xs text-charcoal-400 truncate">{a.email}</span>
                    </button>
                  ))}
                </div>
              </details>
            </div>

            <p className="mt-6 text-center text-sm text-charcoal-500">
              <Link href="/" className="inline-flex items-center gap-1.5 text-forest-600 hover:text-forest-800 font-medium transition-colors">
                ← {t('backToHome')}
              </Link>
            </p>

            <p className="mt-4 text-center text-xs text-charcoal-400 lg:hidden italic">
              {t('maxNetQuote')}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
