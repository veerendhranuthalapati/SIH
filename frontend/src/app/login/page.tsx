'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { login } from '@/lib/api';
import { LanguageSelector, useI18n } from '@/lib/i18n';
import { FARM_HERO_BG } from '@/lib/cropImages';

const DEMO_ACCOUNTS = [
  { roleName: 'Farmer', email: 'ravi@kisanlink.demo', password: 'demo123', icon: '🌾' },
  { roleName: 'Consumer', email: 'consumer@kisanlink.demo', password: 'demo123', icon: '🛒' },
  { roleName: 'Business Buyer', email: 'buyer@kisanlink.demo', password: 'demo123', icon: '🏢' },
  { roleName: 'Logistics', email: 'logistics@kisanlink.demo', password: 'demo123', icon: '🚚' },
  { roleName: 'Admin', email: 'admin@kisanlink.demo', password: 'demo123', icon: '⚙️' },
];

const VALUE_PROPS = [
  {
    icon: '📍',
    title: 'Smart Market Matching',
    desc: 'Real-time mandi prices, transport costs, and net return rankings.',
  },
  {
    icon: '🤝',
    title: 'B2B Bulk Procurement',
    desc: 'Direct aggregation with verified wholesale and institutional buyers.',
  },
  {
    icon: '🚚',
    title: 'Optimized Logistics',
    desc: 'Multi-stop pickup routing and verified freight carriers.',
  },
  {
    icon: '🎙',
    title: 'Multilingual AI Advisor',
    desc: 'Voice assistance in English, हिन्दी, ಕನ್ನಡ, and తెలుగు.',
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showDemo, setShowDemo] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const user = await login(email.trim(), password);
      // Automatic role-based redirect
      router.push(`/dashboard/${user.role}`);
    } catch (err: any) {
      setError(
        err?.message?.includes('401') || err?.message?.includes('Invalid')
          ? 'Email or password is incorrect. Please check and try again.'
          : 'Could not connect to FARM FLOW servers. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(d: typeof DEMO_ACCOUNTS[0]) {
    setEmail(d.email);
    setPassword(d.password);
    setError('');
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#fcfaf5]">
      {/* ---------------------------------------------------------- */}
      {/* LEFT SECTION (55% on Desktop): Rich Agricultural Hero      */}
      {/* ---------------------------------------------------------- */}
      <div className="relative lg:w-[55%] min-h-[40vh] lg:min-h-screen bg-stone-950 text-white flex flex-col justify-between p-6 sm:p-10 lg:p-14 overflow-hidden">
        {/* Background photo with deep forest scrim */}
        <div className="absolute inset-0 z-0">
          <img
            src={FARM_HERO_BG}
            alt="Indian Farmland"
            className="w-full h-full object-cover object-center opacity-45 scale-105 transition-transform duration-1000"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-emerald-950/95 via-emerald-950/80 to-emerald-950/40" />
          <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-transparent to-transparent" />
        </div>

        {/* Brand header */}
        <div className="relative z-10 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3 group">
            <span className="grid place-items-center w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-500 text-emerald-950 text-xl font-black shadow-lg group-hover:scale-105 transition-transform">
              🌾
            </span>
            <div>
              <span className="block text-2xl font-black tracking-tight text-white leading-none">
                FARM FLOW
              </span>
              <span className="block text-[10px] uppercase tracking-[0.22em] text-amber-300 font-bold mt-1">
                Farm-to-Market Intelligence
              </span>
            </div>
          </Link>
        </div>

        {/* Hero Headline & Narrative */}
        <div className="relative z-10 my-auto py-10 max-w-xl">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-black uppercase tracking-wider mb-4 backdrop-blur-md">
            🌱 Intelligent Agricultural Fulfilment
          </span>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white leading-[1.1]">
            Better decisions. <br />
            <span className="text-amber-400">Better markets.</span> <br />
            Better returns.
          </h1>
          <p className="mt-4 text-base sm:text-lg text-stone-200/90 leading-relaxed">
            Your trusted AI companion answering what to sell, where to sell, when to harvest, and how to move your produce.
          </p>

          {/* 4 Value Proposition Cards */}
          <div className="grid sm:grid-cols-2 gap-3.5 mt-8 pt-6 border-t border-white/15">
            {VALUE_PROPS.map((v) => (
              <div key={v.title} className="flex items-start gap-3 p-3 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-sm">
                <span className="text-xl shrink-0 mt-0.5">{v.icon}</span>
                <div>
                  <h2 className="text-xs font-black text-white">{v.title}</h2>
                  <p className="text-[11px] text-stone-300/80 leading-snug mt-0.5">{v.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer info */}
        <div className="relative z-10 text-xs text-stone-400 flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-white/10">
          <span>Smart India Hackathon 2026 · Team Doom Coders</span>
          <span>English · हिन्दी · ಕನ್ನಡ · తెలుగు</span>
        </div>
      </div>

      {/* ---------------------------------------------------------- */}
      {/* RIGHT SECTION (45% on Desktop): Polished Login Card         */}
      {/* ---------------------------------------------------------- */}
      <div className="lg:w-[45%] flex flex-col justify-center px-6 sm:px-12 lg:px-16 py-10 lg:py-16">
        <div className="max-w-md w-full mx-auto">
          {/* Top Bar with Language Selector */}
          <div className="flex items-center justify-between mb-8 pb-4 border-b border-stone-200">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-900">
              Account Login
            </span>
            <LanguageSelector />
          </div>

          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-stone-900">
            Welcome back
          </h2>
          <p className="text-xs sm:text-sm text-stone-500 mt-1">
            Continue to your FARM FLOW workspace and decision cockpit.
          </p>

          {error && (
            <div className="mt-5 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2 animate-rise">
              <span>⚠️</span>
              <span>{error}</span>
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                Email Address or Phone
              </label>
              <input
                type="text"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. ravi@kisanlink.demo or 9876543210"
                className="input !py-3.5 !px-4 !text-sm !rounded-2xl"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setShowPw((s) => !s)}
                  className="text-xs font-semibold text-emerald-800 hover:text-emerald-950"
                >
                  {showPw ? 'Hide' : 'Show'}
                </button>
              </div>
              <input
                type={showPw ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="input !py-3.5 !px-4 !text-sm !rounded-2xl"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-gradient-to-r from-emerald-900 to-emerald-950 hover:from-emerald-800 hover:to-emerald-900 text-amber-300 font-black py-4 rounded-2xl shadow-lg transition-all active:scale-[0.98] disabled:opacity-50 text-sm flex items-center justify-center gap-2"
            >
              {loading ? (
                <span>Signing you in...</span>
              ) : (
                <>
                  <span>Sign In to Workspace</span>
                  <span>→</span>
                </>
              )}
            </button>
          </form>

          {/* Quick Demo Access Accordion */}
          <div className="mt-8 pt-6 border-t border-stone-200">
            <button
              type="button"
              onClick={() => setShowDemo((s) => !s)}
              className="w-full flex items-center justify-between text-xs font-bold text-stone-600 hover:text-stone-900 p-3 rounded-xl bg-stone-100/80 hover:bg-stone-100 transition"
            >
              <span className="flex items-center gap-2">
                <span>🔑</span>
                <span>Try Demo Accounts (1-Click Fill)</span>
              </span>
              <span>{showDemo ? '▲' : '▼'}</span>
            </button>

            {showDemo && (
              <div className="mt-3 grid grid-cols-2 gap-2 animate-rise">
                {DEMO_ACCOUNTS.map((d) => (
                  <button
                    key={d.roleName}
                    type="button"
                    onClick={() => fillDemo(d)}
                    className="flex items-center gap-2 p-2.5 rounded-xl border border-stone-200/80 bg-white hover:border-emerald-500 hover:bg-emerald-50/50 text-left transition"
                  >
                    <span className="text-base">{d.icon}</span>
                    <div className="min-w-0">
                      <span className="block text-xs font-bold text-stone-900 truncate">{d.roleName}</span>
                      <span className="block text-[10px] text-stone-400 truncate">{d.email}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Create Account Link */}
          <div className="mt-8 text-center">
            <p className="text-xs text-stone-500 font-medium">
              New to FARM FLOW?{' '}
              <Link
                href="/signup"
                className="font-black text-emerald-900 hover:text-emerald-950 underline ml-1"
              >
                Create an account →
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
