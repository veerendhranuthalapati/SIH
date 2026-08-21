'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { login } from '@/lib/api';

const DEMO_ACCOUNTS = [
  { email: 'ravi@kisanlink.demo', role: 'Farmer (Ravi)', password: 'demo123' },
  { email: 'consumer@kisanlink.demo', role: 'Consumer', password: 'demo123' },
  { email: 'buyer@kisanlink.demo', role: 'B2B Buyer', password: 'demo123' },
  { email: 'logistics@kisanlink.demo', role: 'Logistics', password: 'demo123' },
  { email: 'admin@kisanlink.demo', role: 'Admin', password: 'demo123' },
];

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
    <div className="min-h-screen flex">
      <div className="hidden lg:flex lg:w-1/2 bg-kisan-800 text-white p-12 flex-col justify-between">
        <div>
          <h1 className="text-4xl font-bold">KISANLINK AI</h1>
          <p className="mt-2 text-kisan-100">SIH 2026 — IHSIH009</p>
        </div>
        <div className="space-y-6">
          <p className="text-xl leading-relaxed text-kisan-50">
            AI-powered farm-to-market decision intelligence. Not just a marketplace — know WHAT, WHERE, WHEN, WHO, and HOW to sell.
          </p>
          <ul className="space-y-2 text-kisan-100">
            <li>✓ Net realization optimization</li>
            <li>✓ B2B supply aggregation</li>
            <li>✓ Logistics route optimization</li>
            <li>✓ Explainable AI recommendations</li>
            <li>✓ English, Hindi, Kannada voice</li>
          </ul>
        </div>
        <p className="text-sm text-kisan-200">Maximize expected NET REALIZATION, not just highest price.</p>
      </div>

      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-md">
          <div className="lg:hidden mb-8">
            <h1 className="text-2xl font-bold text-kisan-800">KISANLINK AI</h1>
          </div>
          <form onSubmit={handleLogin} className="card space-y-4">
            <h2 className="text-xl font-semibold">Sign in</h2>
            {error && <p className="text-red-600 text-sm bg-red-50 p-3 rounded-lg">{error}</p>}
            <div>
              <label className="block text-sm font-medium mb-1">Email</label>
              <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Password</label>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            <button type="submit" className="btn-primary w-full" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <div className="mt-6 card">
            <p className="text-sm font-medium text-gray-600 mb-3">Demo accounts (password: demo123)</p>
            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((a) => (
                <button
                  key={a.email}
                  type="button"
                  className="w-full text-left btn-secondary text-sm"
                  onClick={() => { setEmail(a.email); setPassword(a.password); }}
                >
                  <span className="font-medium">{a.role}</span>
                  <span className="text-gray-400 ml-2">{a.email}</span>
                </button>
              ))}
            </div>
          </div>

          <p className="mt-4 text-center text-sm text-gray-500">
            <Link href="/" className="text-kisan-600 hover:underline">← Back to home</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
