'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { login, register } from '@/lib/api';
import { FarmLandscape } from '@/components/FieldScene';
import { LanguageSelector, useI18n, getLang, type Lang } from '@/lib/i18n';

type RoleOption = 'farmer' | 'consumer' | 'b2b_buyer' | 'logistics';

const ROLE_OPTIONS: { value: RoleOption; labelKey: string; descKey: string }[] = [
  { value: 'farmer', labelKey: 'roleFarmer', descKey: 'descRoleFarmer' },
  { value: 'consumer', labelKey: 'roleConsumer', descKey: 'descRoleConsumer' },
  { value: 'b2b_buyer', labelKey: 'roleBusinessBuyer', descKey: 'descRoleBusinessBuyer' },
  { value: 'logistics', labelKey: 'roleLogistics', descKey: 'descRoleLogistics' },
];

// Per-role optional structured fields (all user-facing, never expose enum codes)
const ROLE_FIELDS: Record<
  RoleOption,
  { key: string; labelKey: string; optional: boolean }[]
> = {
  farmer: [
    { key: 'farmName', labelKey: 'farmName', optional: true },
    { key: 'farmLocation', labelKey: 'farmLocation', optional: true },
    { key: 'primaryProduce', labelKey: 'primaryProduce', optional: true },
  ],
  consumer: [{ key: 'phone', labelKey: 'phone', optional: true }],
  b2b_buyer: [
    { key: 'companyName', labelKey: 'companyName', optional: false },
    { key: 'contactPerson', labelKey: 'contactPerson', optional: true },
    { key: 'businessType', labelKey: 'businessType', optional: true },
  ],
  logistics: [
    { key: 'companyName', labelKey: 'companyName', optional: false },
    { key: 'contactPerson', labelKey: 'contactPerson', optional: true },
    { key: 'serviceArea', labelKey: 'serviceArea', optional: true },
    { key: 'fleetInfo', labelKey: 'fleetInfo', optional: true },
  ],
};

type SignupState = 'idle' | 'submitting' | 'success' | 'error';

export default function SignupPage() {
  const router = useRouter();
  const { t } = useI18n();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [role, setRole] = useState<RoleOption>('farmer');
  const [extra, setExtra] = useState<Record<string, string>>({});
  const [showPw, setShowPw] = useState(false);
  const [state, setState] = useState<SignupState>('idle');
  const [error, setError] = useState('');

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (password !== confirm) {
      setState('error');
      setError(t('passwordMismatch'));
      return;
    }
    setState('submitting');
    try {
      const name = fullName.trim();
      await register({
        email: email.trim(),
        password,
        full_name: name,
        phone: extra.phone?.trim() || undefined,
        role,
        preferred_language: getLang(),
        farm_name: extra.farmName?.trim() || undefined,
        farm_location: extra.farmLocation?.trim() || undefined,
        primary_produce: extra.primaryProduce?.trim() || undefined,
        company_name: extra.companyName?.trim() || undefined,
        contact_person: extra.contactPerson?.trim() || undefined,
        service_area: extra.serviceArea?.trim() || undefined,
        business_type: extra.businessType?.trim() || undefined,
        fleet_info: extra.fleetInfo?.trim() || undefined,
      });
      setState('success');
      // Post-signup auto-login (backend returns a JWT on login).
      try {
        await login(email.trim(), password);
        router.push(`/dashboard/${role}`);
      } catch {
        router.push('/login');
      }
    } catch (err: unknown) {
      setState('error');
      const msg = err instanceof Error ? err.message : '';
      if (/already registered|email already/i.test(msg)) setError(t('emailExists'));
      else setError(t('registrationFailed'));
    }
  }

  const fields = ROLE_FIELDS[role];

  return (
    <div className="relative min-h-screen bg-forest-950">
      <div className="fixed inset-0" aria-hidden="true">
        <FarmLandscape className="absolute inset-0 w-full h-full" />
      </div>

      <div className="relative min-h-screen flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="lg:bg-white/85 lg:backdrop-blur-md lg:border lg:border-white/60 lg:shadow-[0_30px_70px_-30px_rgba(6,23,17,0.65)] rounded-xl p-6 sm:p-9 lg:bg-forest-900/80">
            <header className="flex items-center justify-between gap-3 mb-6">
              <div className="flex items-center gap-3">
                <span className="grid place-items-center w-9 h-9 rounded-lg bg-gold-400 text-forest-900 font-black text-base shadow-lift">K</span>
                <span className="font-bold tracking-tight text-white lg:text-charcoal-900 text-lg">KISANLINK AI</span>
              </div>
              <div className="text-forest-100 lg:text-charcoal-700">
                <LanguageSelector className="[&_select]:text-forest-100 [&_select]:lg:text-charcoal-700 [&_select]:border-white/25 [&_select]:lg:border-charcoal-900/20" />
              </div>
            </header>

            <form onSubmit={handleSignup} className="space-y-4" noValidate>
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-white lg:text-charcoal-900">{t('createAccount')}</h2>
                <p className="text-sm text-white/75 lg:text-charcoal-500 mt-1">{t('joinWorkspace')}</p>
              </div>

              {state === 'success' && (
                <p className="mb-2 text-sm text-green-700 bg-green-50 border border-green-200 rounded-lg px-3 py-2.5" role="status">
                  {t('accountCreated')} {t('redirecting')}
                </p>
              )}
              {state === 'error' && error && (
                <p className="mb-2 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2.5" role="alert">
                  {error}
                </p>
              )}

              <div>
                <label htmlFor="signup-name" className="block text-sm font-semibold text-black lg:text-charcoal-700 mb-1.5">
                  {t('fullName')} *
                </label>
                <input
                  id="signup-name"
                  className="input"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>

              <div>
                <label htmlFor="signup-email" className="block text-sm font-semibold text-black lg:text-charcoal-700 mb-1.5">
                  {t('email')} *
                </label>
                <input
                  id="signup-email"
                  className="input"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div>
                <label htmlFor="signup-password" className="block text-sm font-semibold text-black lg:text-charcoal-700 mb-1.5">
                  {t('password')} *
                </label>
                <div className="relative">
                  <input
                    id="signup-password"
                    className="input pr-16"
                    type={showPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={8}
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-0 px-3 text-xs font-semibold text-forest-600 hover:text-forest-800 lg:text-forest-700"
                    onClick={() => setShowPw((s) => !s)}
                    aria-label={showPw ? t('hidePassword') : t('showPassword')}
                  >
                    {showPw ? t('hidePassword') : t('showPassword')}
                  </button>
                </div>
                <p className="mt-1 text-xs text-black/60 lg:text-charcoal-400">{t('atLeast8Chars')}</p>
              </div>

              <div>
                <label htmlFor="signup-confirm" className="block text-sm font-semibold text-black lg:text-charcoal-700 mb-1.5">
                  {t('confirmPassword')} *
                </label>
                <div className="relative">
                  <input
                    id="signup-confirm"
                    className="input pr-16"
                    type={showPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    required
                    minLength={8}
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-0 px-3 text-xs font-semibold text-forest-600 hover:text-forest-800 lg:text-forest-700"
                    onClick={() => setShowPw((s) => !s)}
                    aria-label={showPw ? t('hidePassword') : t('showPassword')}
                  >
                    {showPw ? t('hidePassword') : t('showPassword')}
                  </button>
                </div>
                {confirm.length > 0 && confirm !== password && (
                  <p className="mt-1 text-xs text-red-600" role="alert">{t('passwordMismatch')}</p>
                )}
              </div>

              <div>
                <span className="block text-sm font-semibold text-black lg:text-charcoal-700 mb-1.5">{t('iAmA')}</span>
                <div className="grid grid-cols-2 gap-2">
                  {ROLE_OPTIONS.map((opt) => {
                    const active = role === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setRole(opt.value)}
                        aria-pressed={active}
                        className={`text-left rounded-lg border px-3 py-2 transition-colors ${
                          active
                            ? 'border-forest-500 bg-forest-500/30 text-white lg:bg-forest-500/15 lg:text-forest-700'
                            : 'border-white/25 bg-white/5 text-white/75 lg:border-charcoal-900/15 lg:bg-white lg:text-charcoal-500'
                        }`}
                      >
                        <span className="block text-sm font-semibold">{t(opt.labelKey)}</span>
                        <span className="block text-[11px] opacity-80">{t(opt.descKey)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {fields.map((f) => (
                <div key={f.key}>
                  <label htmlFor={`signup-${f.key}`} className="block text-sm font-semibold text-black lg:text-charcoal-700 mb-1.5">
                    {t(f.labelKey)}
                    {!f.optional && <span className="text-red-600"> *</span>}
                  </label>
                  <input
                    id={`signup-${f.key}`}
                    className="input"
                    type="text"
                    autoComplete="off"
                    value={extra[f.key] || ''}
                    onChange={(e) => setExtra((s) => ({ ...s, [f.key]: e.target.value }))}
                    required={!f.optional}
                  />
                </div>
              ))}

              <button type="submit" className="btn-primary w-full !py-3 text-base" disabled={state === 'submitting'}>
                {state === 'submitting' ? t('creatingAccount') : t('createAccount')}
              </button>
            </form>

            <p className="mt-5 text-center text-sm text-black/70 lg:text-charcoal-600">
              {t('alreadyHaveAccount')}{' '}
              <Link href="/login" className="font-semibold text-forest-600 hover:text-forest-800">
                {t('signIn2')}
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
