'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { login } from '@/lib/api';
import { FarmLandscape } from '@/components/FieldScene';

const DEMO_ACCOUNTS = [
  { email: 'ravi@kisanlink.demo', role: 'Farmer (Ravi)', password: 'demo123' },
  { email: 'consumer@kisanlink.demo', role: 'Consumer', password: 'demo123' },
  { email: 'buyer@kisanlink.demo', role: 'B2B Buyer', password: 'demo123' },
  { email: 'logistics@kisanlink.demo', role: 'Logistics', password: 'demo123' },
  { email: 'admin@kisanlink.demo', role: 'Admin', password: 'demo123' },
];

const KNOW_LINES = ['WHAT', 'WHERE', 'WHEN', 'WHO', 'HOW'] as const;

const VALUE_POINTS = [
  { title: 'Net realization', desc: 'Regional price + logistics intelligence' },
  { title: 'B2B procurement', desc: 'Aggregate supply from multiple farmers' },
  { title: 'Logistics', desc: 'Optimize how produce moves' },
  { title: 'Explainable AI', desc: 'Every recommendation has a reason' },
] as const;

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('ravi@kisanlink.demo');
  const [password, setPassword] = useState('demo123');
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
      setError('Login failed. Is the backend running on port 8000?');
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
              {KNOW_LINES.map((word) => (
                <p key={word} className="text-xl sm:text-2xl font-semibold tracking-tight text-rice-100/95">
                  Know <span className="text-gold-300">{word}</span> to sell.
                  {word === 'HOW' && <span className="text-rice-200/80"> Move it.</span>}
                </p>
              ))}
            </div>

            <dl className="mt-11 grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-5 border-t border-white/15 pt-7 max-w-xl">
              {VALUE_POINTS.map((v) => (
                <div key={v.title}>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.18em] text-rice-100">{v.title}</dt>
                  <dd className="mt-1 text-sm text-rice-200/75 leading-snug">{v.desc}</dd>
                </div>
              ))}
            </dl>
          </div>

          <footer className="relative mt-auto hidden lg:block">
            <p className="text-sm text-rice-200/60 italic">
              Maximize expected net realization, not just highest price.
            </p>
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
              {!loading && error && (
                <p className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2.5" role="alert">
                  {error}
                </p>
              )}

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-charcoal-900">Sign in</h2>
                  <p className="text-sm text-charcoal-500 mt-1">Continue to your decision workspace.</p>
                </div>
                <div>
                  <label htmlFor="login-email" className="block text-sm font-semibold text-charcoal-700 mb-1.5">
                    Email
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
                    Password
                  </label>
                  <input
                    id="login-password"
                    className="input"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
                <button type="submit" className="btn-primary w-full !py-3 text-base" disabled={loading}>
                  {loading ? 'Signing in…' : 'Sign in'}
                </button>
              </form>

              {/* Demo access — secondary to the primary action */}
              <details className="group mt-6">
                <summary className="cursor-pointer select-none list-none flex items-center justify-between text-sm font-semibold text-charcoal-500 hover:text-charcoal-700 transition-colors">
                  Demo accounts
                  <span className="text-xs font-medium text-charcoal-400 group-open:hidden">show</span>
                  <span className="hidden text-xs font-medium text-charcoal-400 group-open:inline">hide</span>
                </summary>
                <p className="mt-2.5 text-xs text-charcoal-400">SIH judging build · password demo123</p>
                <div className="mt-2 space-y-1.5">
                  {DEMO_ACCOUNTS.map((a) => (
                    <button
                      key={a.email}
                      type="button"
                      className="w-full text-left text-sm rounded-lg border border-charcoal-900/10 bg-white hover:border-forest-400 hover:bg-forest-50/60 transition-colors px-3 py-2 flex items-baseline justify-between gap-2"
                      onClick={() => { setEmail(a.email); setPassword(a.password); }}
                    >
                      <span className="font-semibold text-charcoal-700">{a.role}</span>
                      <span className="text-xs text-charcoal-400 truncate">{a.email}</span>
                    </button>
                  ))}
                </div>
              </details>
            </div>

            <p className="mt-6 text-center text-sm text-charcoal-500">
              <Link href="/" className="inline-flex items-center gap-1.5 text-forest-600 hover:text-forest-800 font-medium transition-colors">
                ← Back to home
              </Link>
            </p>

            <p className="mt-4 text-center text-xs text-charcoal-400 lg:hidden italic">
              Maximize expected net realization, not just highest price.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
