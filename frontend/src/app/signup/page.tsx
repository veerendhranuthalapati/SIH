'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { login, register, setUser } from '@/lib/api';
import { LanguageSelector, useI18n, setLang, type Lang } from '@/lib/i18n';
import { FARM_HERO_BG } from '@/lib/cropImages';

type RoleOption = 'farmer' | 'consumer' | 'b2b_buyer' | 'logistics';

const ROLES: {
  value: RoleOption;
  title: string;
  icon: string;
  desc: string;
  badge: string;
}[] = [
  {
    value: 'farmer',
    title: 'Farmer',
    icon: '🌾',
    desc: 'Sell your harvest at higher net returns and discover the best regional mandis.',
    badge: 'Harvest & Sales',
  },
  {
    value: 'b2b_buyer',
    title: 'Business Buyer',
    icon: '🏢',
    desc: 'Source bulk agricultural produce directly from verified farmers and aggregated supply.',
    badge: 'Bulk Procurement',
  },
  {
    value: 'logistics',
    title: 'Logistics Provider',
    icon: '🚚',
    desc: 'Provide freight transport, optimize multi-farm pickup routes, and deliver loads.',
    badge: 'Freight & Haulage',
  },
  {
    value: 'consumer',
    title: 'Consumer',
    icon: '🛒',
    desc: 'Buy farm-fresh produce directly from local farmers at fair prices.',
    badge: 'Direct Marketplace',
  },
];

const CROP_OPTIONS = [
  { id: 'Tomato', label: 'Tomato', emoji: '🍅' },
  { id: 'Onion', label: 'Onion', emoji: '🧅' },
  { id: 'Potato', label: 'Potato', emoji: '🥔' },
  { id: 'Rice', label: 'Rice / Paddy', emoji: '🌾' },
  { id: 'Wheat', label: 'Wheat', emoji: '🌾' },
  { id: 'Chili', label: 'Green Chili', emoji: '🌶️' },
  { id: 'Carrot', label: 'Carrot', emoji: '🥕' },
];

const STATES = [
  'Karnataka',
  'Telangana',
  'Andhra Pradesh',
  'Maharashtra',
  'Tamil Nadu',
  'Kerala',
  'Gujarat',
  'Madhya Pradesh',
  'Punjab',
  'Uttar Pradesh',
];

export default function SignupPage() {
  const router = useRouter();
  const { t } = useI18n();

  // Multi-step state: 1: Role, 2: Account, 3: Details, 4: Summary
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Form Fields
  const [role, setRole] = useState<RoleOption>('farmer');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedLang, setSelectedLang] = useState<Lang>('en');

  // Role-specific fields
  // Farmer
  const [farmName, setFarmName] = useState('');
  const [farmLocation, setFarmLocation] = useState('Mysuru Rural');
  const [stateName, setStateName] = useState('Karnataka');
  const [district, setDistrict] = useState('Mysuru');
  const [acreage, setAcreage] = useState('5.0');
  const [selectedCrops, setSelectedCrops] = useState<string[]>(['Tomato']);

  // Business Buyer
  const [companyName, setCompanyName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [businessType, setBusinessType] = useState('Processor');
  const [targetRegion, setTargetRegion] = useState('Hyderabad Region');

  // Logistics
  const [logisticsCompany, setLogisticsCompany] = useState('');
  const [serviceArea, setServiceArea] = useState('Karnataka → Telangana');
  const [vehicleType, setVehicleType] = useState('Medium Truck');
  const [vehicleCapacityKg, setVehicleCapacityKg] = useState('3000');

  // UI state
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  function toggleCrop(cropId: string) {
    setSelectedCrops((prev) =>
      prev.includes(cropId) ? prev.filter((c) => c !== cropId) : [...prev, cropId]
    );
  }

  function validateStep2(): boolean {
    if (!fullName.trim()) {
      setError('Please enter your full name.');
      return false;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Please enter a valid email address.');
      return false;
    }
    if (!phone.trim() || phone.replace(/\D/g, '').length < 10) {
      setError('Please enter a valid 10-digit mobile phone number.');
      return false;
    }
    if (!password || password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return false;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please re-enter.');
      return false;
    }
    setError('');
    return true;
  }

  function validateStep3(): boolean {
    if (role === 'farmer') {
      if (!farmLocation.trim()) {
        setError('Please provide your farm location or village name.');
        return false;
      }
      const ac = Number(acreage);
      if (isNaN(ac) || ac <= 0) {
        setError('Please enter a valid farm size in acres (e.g. 5.0).');
        return false;
      }
      if (selectedCrops.length === 0) {
        setError('Please select at least one primary crop that you grow.');
        return false;
      }
    } else if (role === 'b2b_buyer') {
      if (!companyName.trim()) {
        setError('Please enter your business or company name.');
        return false;
      }
    } else if (role === 'logistics') {
      if (!logisticsCompany.trim()) {
        setError('Please enter your logistics company or fleet name.');
        return false;
      }
      const cap = Number(vehicleCapacityKg);
      if (isNaN(cap) || cap <= 0) {
        setError('Please enter a valid vehicle payload capacity in kg (e.g. 3000).');
        return false;
      }
    }
    setError('');
    return true;
  }

  async function handleFinalSubmit() {
    setError('');
    setLoading(true);
    try {
      const primaryProduce =
        selectedCrops.length > 0 ? selectedCrops.join(', ') : undefined;

      const registeredUser = await register({
        email: email.trim().toLowerCase(),
        password,
        full_name: fullName.trim(),
        phone: phone.trim(),
        role,
        preferred_language: selectedLang,
        farm_name: farmName.trim() || (role === 'farmer' ? `${fullName.trim()}'s Farm` : undefined),
        farm_location: farmLocation.trim() || undefined,
        district: district.trim() || undefined,
        state: stateName.trim() || undefined,
        acreage: acreage ? Number(acreage) : undefined,
        primary_produce: primaryProduce,
        company_name: companyName.trim() || logisticsCompany.trim() || undefined,
        contact_person: contactPerson.trim() || fullName.trim(),
        service_area: serviceArea.trim() || undefined,
        business_type: businessType.trim() || undefined,
        vehicle_type: vehicleType.trim() || undefined,
        vehicle_capacity_kg: vehicleCapacityKg ? Number(vehicleCapacityKg) : undefined,
      });

      setSuccess(true);
      setLang(selectedLang);

      // Auto login
      try {
        const loggedInUser = await login(email.trim().toLowerCase(), password);
        setTimeout(() => {
          router.push(`/dashboard/${loggedInUser.role}`);
        }, 1200);
      } catch {
        setTimeout(() => {
          router.push('/login');
        }, 1200);
      }
    } catch (err: any) {
      const msg = err?.message || '';
      if (/already registered|email already/i.test(msg)) {
        setError('An account with this email already exists. Please sign in instead.');
      } else {
        setError(msg || 'Failed to create account. Please check your details and try again.');
      }
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#fcfaf5]">
      {/* ---------------------------------------------------------- */}
      {/* LEFT COLUMN: Agricultural Branding & Step Progress         */}
      {/* ---------------------------------------------------------- */}
      <div className="relative lg:w-[40%] bg-stone-950 text-white flex flex-col justify-between p-6 sm:p-10 lg:p-12 overflow-hidden">
        {/* Background photo with overlay */}
        <div className="absolute inset-0 z-0">
          <img
            src={FARM_HERO_BG}
            alt="Farmland Landscape"
            className="w-full h-full object-cover opacity-35 scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-emerald-950/90 to-emerald-950/80" />
        </div>

        {/* Brand header */}
        <div className="relative z-10">
          <Link href="/" className="flex items-center gap-3">
            <span className="grid place-items-center w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-500 text-emerald-950 text-xl font-black shadow-lg">
              🌾
            </span>
            <div>
              <span className="block text-2xl font-black tracking-tight text-white leading-none">
                FARM FLOW
              </span>
              <span className="block text-[10px] uppercase tracking-[0.22em] text-amber-300 font-bold mt-1">
                Onboarding & Setup
              </span>
            </div>
          </Link>

          <div className="mt-8">
            <h1 className="text-2xl sm:text-3xl font-black text-white leading-tight">
              Join India&apos;s intelligent farm-to-market network.
            </h1>
            <p className="text-xs sm:text-sm text-stone-300 mt-2">
              Empowering farmers, wholesale buyers, and freight logistics with verified real-time mandi intelligence.
            </p>
          </div>
        </div>

        {/* Progress Stepper List */}
        <div className="relative z-10 my-8 space-y-4">
          {[
            { num: 1, label: 'Choose Role', desc: 'Farmer, Buyer, or Logistics' },
            { num: 2, label: 'Account Details', desc: 'Name, email, and password' },
            { num: 3, label: 'Profile Information', desc: 'Farm size, crops, or fleet' },
            { num: 4, label: 'Review & Launch', desc: 'Confirm your profile' },
          ].map((s) => {
            const isCurrent = step === s.num;
            const isDone = step > s.num;
            return (
              <div key={s.num} className="flex items-center gap-3.5">
                <span
                  className={`grid place-items-center w-8 h-8 rounded-full text-xs font-black transition-all ${
                    isDone
                      ? 'bg-amber-400 text-emerald-950 shadow-md'
                      : isCurrent
                      ? 'bg-white text-emerald-950 ring-4 ring-amber-400/40 font-black'
                      : 'bg-white/10 text-stone-400 border border-white/15'
                  }`}
                >
                  {isDone ? '✓' : s.num}
                </span>
                <div>
                  <p className={`text-xs font-bold ${isCurrent ? 'text-white font-black' : isDone ? 'text-stone-200' : 'text-stone-400'}`}>
                    {s.label}
                  </p>
                  <p className="text-[11px] text-stone-400">{s.desc}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="relative z-10 text-xs text-stone-400 pt-4 border-t border-white/10 flex items-center justify-between">
          <span>Already have an account?</span>
          <Link href="/login" className="font-bold text-amber-300 hover:text-white underline">
            Sign In →
          </Link>
        </div>
      </div>

      {/* ---------------------------------------------------------- */}
      {/* RIGHT COLUMN: Multi-Step Interactive Form Cards            */}
      {/* ---------------------------------------------------------- */}
      <div className="lg:w-[60%] flex flex-col justify-center px-6 sm:px-12 lg:px-16 py-10 lg:py-14">
        <div className="max-w-xl w-full mx-auto">
          {/* Top Bar with Step indicator & Language */}
          <div className="flex items-center justify-between pb-4 mb-6 border-b border-stone-200">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-900">
              Step {step} of 4
            </span>
            <LanguageSelector />
          </div>

          {error && (
            <div className="mb-6 p-3.5 rounded-2xl bg-rose-50 border border-rose-300 text-rose-900 text-xs font-bold flex items-center gap-2 animate-rise">
              <span>⚠️</span>
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="mb-6 p-5 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-center animate-rise">
              <span className="text-4xl block mb-2">🎉</span>
              <h3 className="text-lg font-black">Welcome to FARM FLOW!</h3>
              <p className="text-xs text-emerald-800 mt-1">Your workspace has been created. Redirecting to your dashboard...</p>
            </div>
          )}

          {/* ======================================================== */}
          {/* STEP 1: ROLE SELECTION                                   */}
          {/* ======================================================== */}
          {step === 1 && (
            <div className="animate-rise space-y-5">
              <div>
                <h2 className="text-2xl sm:text-3xl font-black text-stone-900">
                  How will you use FARM FLOW?
                </h2>
                <p className="text-xs sm:text-sm text-stone-500 mt-1">
                  Select your primary role to configure your dedicated workspace.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                {ROLES.map((r) => {
                  const isSelected = role === r.value;
                  return (
                    <button
                      key={r.value}
                      type="button"
                      onClick={() => { setRole(r.value); setError(''); }}
                      className={`p-5 rounded-3xl border text-left transition-all relative flex flex-col justify-between ${
                        isSelected
                          ? 'border-emerald-600 bg-emerald-50/50 shadow-md ring-2 ring-emerald-500/30'
                          : 'border-stone-200 bg-white hover:border-stone-400 hover:bg-stone-50/50'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-3xl">{r.icon}</span>
                          <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">
                            {r.badge}
                          </span>
                        </div>
                        <h3 className="text-lg font-black text-stone-900 mt-3">
                          {r.title}
                        </h3>
                        <p className="text-xs text-stone-500 mt-1 leading-relaxed">
                          {r.desc}
                        </p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-stone-200/50 flex items-center justify-between text-xs font-bold">
                        <span className={isSelected ? 'text-emerald-800' : 'text-stone-400'}>
                          {isSelected ? '✓ Selected' : 'Select'}
                        </span>
                        <span className="text-base">{isSelected ? '🟢' : '⚪'}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="pt-4 flex justify-end">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="bg-emerald-900 hover:bg-emerald-800 text-amber-300 font-black px-8 py-3.5 rounded-2xl shadow-lg transition active:scale-95 text-sm flex items-center gap-2"
                >
                  <span>Continue to Account Details</span>
                  <span>→</span>
                </button>
              </div>
            </div>
          )}

          {/* ======================================================== */}
          {/* STEP 2: ACCOUNT CREDENTIALS                              */}
          {/* ======================================================== */}
          {step === 2 && (
            <div className="animate-rise space-y-4">
              <div>
                <h2 className="text-2xl sm:text-3xl font-black text-stone-900">
                  Create your login account
                </h2>
                <p className="text-xs sm:text-sm text-stone-500 mt-1">
                  Enter your contact details and secure password.
                </p>
              </div>

              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Ravi Kumar"
                    className="input !py-3 !px-4 !text-sm !rounded-2xl"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="e.g. ravi@farmflow.in"
                      className="input !py-3 !px-4 !text-sm !rounded-2xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                      Phone Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="e.g. 9876543210"
                      className="input !py-3 !px-4 !text-sm !rounded-2xl"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                      Password (min 6 chars) *
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create password"
                      className="input !py-3 !px-4 !text-sm !rounded-2xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                      Confirm Password *
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirm password"
                      className="input !py-3 !px-4 !text-sm !rounded-2xl"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="text-xs font-semibold text-emerald-800 hover:text-emerald-950"
                  >
                    {showPassword ? 'Hide Passwords' : 'Show Passwords'}
                  </button>

                  <div>
                    <label className="text-xs font-bold text-stone-600 mr-2">Language:</label>
                    <select
                      value={selectedLang}
                      onChange={(e) => setSelectedLang(e.target.value as Lang)}
                      className="text-xs font-bold bg-white border border-stone-300 rounded-xl px-2 py-1"
                    >
                      <option value="en">English</option>
                      <option value="hi">हिन्दी</option>
                      <option value="kn">ಕನ್ನಡ</option>
                      <option value="te">తెలుగు</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="pt-5 flex items-center justify-between border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="btn-secondary !rounded-2xl text-xs font-bold"
                >
                  ← Back to Role
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (validateStep2()) setStep(3);
                  }}
                  className="bg-emerald-900 hover:bg-emerald-800 text-amber-300 font-black px-6 py-3 rounded-2xl shadow-md text-xs flex items-center gap-2"
                >
                  <span>Continue to Profile Setup</span>
                  <span>→</span>
                </button>
              </div>
            </div>
          )}

          {/* ======================================================== */}
          {/* STEP 3: ROLE-SPECIFIC ONBOARDING DETAILS                 */}
          {/* ======================================================== */}
          {step === 3 && (
            <div className="animate-rise space-y-4">
              {/* 3A: FARMER ONBOARDING */}
              {role === 'farmer' && (
                <>
                  <div>
                    <h2 className="text-2xl sm:text-3xl font-black text-stone-900">
                      Tell us about your farm
                    </h2>
                    <p className="text-xs sm:text-sm text-stone-500 mt-1">
                      This information powers your personalized mandi price rankings and harvest selling advice.
                    </p>
                  </div>

                  <div className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                        Farm Name (Optional)
                      </label>
                      <input
                        type="text"
                        value={farmName}
                        onChange={(e) => setFarmName(e.target.value)}
                        placeholder={`e.g. ${fullName || 'Ravi'}'s Farm`}
                        className="input !py-3 !px-4 !text-sm !rounded-2xl"
                      />
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                          State *
                        </label>
                        <select
                          value={stateName}
                          onChange={(e) => setStateName(e.target.value)}
                          className="input !py-3 !px-4 !text-sm !rounded-2xl"
                        >
                          {STATES.map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                          District *
                        </label>
                        <input
                          type="text"
                          required
                          value={district}
                          onChange={(e) => setDistrict(e.target.value)}
                          placeholder="e.g. Mysuru, Mandya, Kolar"
                          className="input !py-3 !px-4 !text-sm !rounded-2xl"
                        />
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                          Village / Location Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={farmLocation}
                          onChange={(e) => setFarmLocation(e.target.value)}
                          placeholder="e.g. Mysuru Rural, Hunsur"
                          className="input !py-3 !px-4 !text-sm !rounded-2xl"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                          Farm Size (Acres) *
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min="0.1"
                          required
                          value={acreage}
                          onChange={(e) => setAcreage(e.target.value)}
                          placeholder="e.g. 5.5"
                          className="input !py-3 !px-4 !text-sm !rounded-2xl"
                        />
                      </div>
                    </div>

                    {/* Crop Picker */}
                    <div>
                      <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-2">
                        What crops do you grow? (Select all that apply) *
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {CROP_OPTIONS.map((c) => {
                          const isPicked = selectedCrops.includes(c.id);
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => toggleCrop(c.id)}
                              className={`px-3.5 py-2 rounded-2xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                                isPicked
                                  ? 'bg-emerald-900 text-amber-300 shadow-sm scale-105'
                                  : 'bg-white border border-stone-300 text-stone-700 hover:border-emerald-600'
                              }`}
                            >
                              <span>{c.emoji}</span>
                              <span>{c.label}</span>
                              {isPicked && <span>✓</span>}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* 3B: BUSINESS BUYER ONBOARDING */}
              {role === 'b2b_buyer' && (
                <>
                  <div>
                    <h2 className="text-2xl sm:text-3xl font-black text-stone-900">
                      Tell us about your business
                    </h2>
                    <p className="text-xs sm:text-sm text-stone-500 mt-1">
                      Setup your procurement profile to aggregate bulk harvest orders directly from farmers.
                    </p>
                  </div>

                  <div className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                        Company / Business Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="e.g. FreshHarvest Foods Ltd"
                        className="input !py-3 !px-4 !text-sm !rounded-2xl"
                      />
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                          Business Type *
                        </label>
                        <select
                          value={businessType}
                          onChange={(e) => setBusinessType(e.target.value)}
                          className="input !py-3 !px-4 !text-sm !rounded-2xl"
                        >
                          <option value="Processor">Food Processor</option>
                          <option value="Wholesaler">Wholesaler / Mandi Trader</option>
                          <option value="Retailer">Supermarket / Retail Chain</option>
                          <option value="Restaurant">Restaurant / Hotel Chain</option>
                          <option value="Exporter">Agri Exporter</option>
                          <option value="Institution">Institutional Buyer</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                          Delivery Hub / Region
                        </label>
                        <input
                          type="text"
                          value={targetRegion}
                          onChange={(e) => setTargetRegion(e.target.value)}
                          placeholder="e.g. Hyderabad, Bengaluru"
                          className="input !py-3 !px-4 !text-sm !rounded-2xl"
                        />
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* 3C: LOGISTICS PROVIDER ONBOARDING */}
              {role === 'logistics' && (
                <>
                  <div>
                    <h2 className="text-2xl sm:text-3xl font-black text-stone-900">
                      Tell us about your fleet & operations
                    </h2>
                    <p className="text-xs sm:text-sm text-stone-500 mt-1">
                      Configure your vehicle specs to receive automated farm-to-mandi haulage assignments.
                    </p>
                  </div>

                  <div className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                        Transport Provider Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={logisticsCompany}
                        onChange={(e) => setLogisticsCompany(e.target.value)}
                        placeholder="e.g. Karnataka Agri Logistics"
                        className="input !py-3 !px-4 !text-sm !rounded-2xl"
                      />
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                          Primary Vehicle Type *
                        </label>
                        <select
                          value={vehicleType}
                          onChange={(e) => setVehicleType(e.target.value)}
                          className="input !py-3 !px-4 !text-sm !rounded-2xl"
                        >
                          <option value="Mini Van">Mini Van (1,000 kg)</option>
                          <option value="Medium Truck">Medium Truck (3,000 kg)</option>
                          <option value="Heavy Truck">Heavy Truck (5,000 - 10,000 kg)</option>
                          <option value="Reefer Cold Van">Refrigerated Cold Van</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                          Vehicle Payload Capacity (kg) *
                        </label>
                        <input
                          type="number"
                          required
                          value={vehicleCapacityKg}
                          onChange={(e) => setVehicleCapacityKg(e.target.value)}
                          placeholder="e.g. 3000"
                          className="input !py-3 !px-4 !text-sm !rounded-2xl"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                        Service Corridor / Operating Area
                      </label>
                      <input
                        type="text"
                        value={serviceArea}
                        onChange={(e) => setServiceArea(e.target.value)}
                        placeholder="e.g. Karnataka → Telangana"
                        className="input !py-3 !px-4 !text-sm !rounded-2xl"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* 3D: CONSUMER ONBOARDING */}
              {role === 'consumer' && (
                <>
                  <div>
                    <h2 className="text-2xl sm:text-3xl font-black text-stone-900">
                      Your Shopping Location
                    </h2>
                    <p className="text-xs sm:text-sm text-stone-500 mt-1">
                      Enter your city to discover fresh produce from nearby farmers.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                      City / Delivery Area
                    </label>
                    <input
                      type="text"
                      value={farmLocation}
                      onChange={(e) => setFarmLocation(e.target.value)}
                      placeholder="e.g. Bengaluru, Mysuru, Hyderabad"
                      className="input !py-3 !px-4 !text-sm !rounded-2xl"
                    />
                  </div>
                </>
              )}

              <div className="pt-5 flex items-center justify-between border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="btn-secondary !rounded-2xl text-xs font-bold"
                >
                  ← Back to Account
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (validateStep3()) setStep(4);
                  }}
                  className="bg-emerald-900 hover:bg-emerald-800 text-amber-300 font-black px-6 py-3 rounded-2xl shadow-md text-xs flex items-center gap-2"
                >
                  <span>Review Profile</span>
                  <span>→</span>
                </button>
              </div>
            </div>
          )}

          {/* ======================================================== */}
          {/* STEP 4: REVIEW & CONFIRMATION SUMMARY                    */}
          {/* ======================================================== */}
          {step === 4 && (
            <div className="animate-rise space-y-5">
              <div>
                <h2 className="text-2xl sm:text-3xl font-black text-stone-900">
                  Review & Confirm Profile
                </h2>
                <p className="text-xs sm:text-sm text-stone-500 mt-1">
                  Confirm your details below to create your FARM FLOW profile and launch your workspace.
                </p>
              </div>

              {/* Profile Summary Card */}
              <div className="rounded-3xl border-2 border-emerald-600/30 bg-gradient-to-br from-white to-[#fcfaf4] p-6 shadow-panel space-y-4">
                <div className="flex items-center justify-between pb-4 border-b border-stone-200">
                  <div className="flex items-center gap-3">
                    <span className="grid place-items-center w-12 h-12 rounded-2xl bg-emerald-900 text-amber-300 text-xl font-black">
                      {role === 'farmer' ? '🌾' : role === 'b2b_buyer' ? '🏢' : role === 'logistics' ? '🚚' : '🛒'}
                    </span>
                    <div>
                      <h3 className="text-lg font-black text-stone-900">{fullName}</h3>
                      <p className="text-xs text-stone-500">{email} · {phone}</p>
                    </div>
                  </div>
                  <span className="text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-emerald-100 text-emerald-800">
                    {role.replace('_', ' ')}
                  </span>
                </div>

                {role === 'farmer' && (
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/60">
                      <span className="text-stone-400 font-bold uppercase">Location</span>
                      <p className="font-bold text-stone-900 mt-0.5">{farmLocation}, {district}, {stateName}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/60">
                      <span className="text-stone-400 font-bold uppercase">Farm Size</span>
                      <p className="font-bold text-stone-900 mt-0.5">{acreage} Acres</p>
                    </div>
                    <div className="col-span-2 p-3 rounded-xl bg-stone-50 border border-stone-200/60">
                      <span className="text-stone-400 font-bold uppercase">Primary Crops</span>
                      <p className="font-bold text-emerald-800 mt-0.5">{selectedCrops.join(', ')}</p>
                    </div>
                  </div>
                )}

                {role === 'b2b_buyer' && (
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/60">
                      <span className="text-stone-400 font-bold uppercase">Company</span>
                      <p className="font-bold text-stone-900 mt-0.5">{companyName}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/60">
                      <span className="text-stone-400 font-bold uppercase">Business Type</span>
                      <p className="font-bold text-stone-900 mt-0.5">{businessType}</p>
                    </div>
                  </div>
                )}

                {role === 'logistics' && (
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/60">
                      <span className="text-stone-400 font-bold uppercase">Fleet Name</span>
                      <p className="font-bold text-stone-900 mt-0.5">{logisticsCompany}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/60">
                      <span className="text-stone-400 font-bold uppercase">Vehicle & Capacity</span>
                      <p className="font-bold text-stone-900 mt-0.5">{vehicleType} ({vehicleCapacityKg} kg)</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-4 flex items-center justify-between border-t border-stone-200">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setStep(3)}
                  className="btn-secondary !rounded-2xl text-xs font-bold"
                >
                  ← Edit Details
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleFinalSubmit}
                  className="bg-gradient-to-r from-emerald-900 to-emerald-950 hover:from-emerald-800 hover:to-emerald-900 text-amber-300 font-black px-8 py-4 rounded-2xl shadow-xl transition active:scale-[0.98] disabled:opacity-50 text-sm flex items-center gap-2"
                >
                  {loading ? (
                    <span>Creating your profile...</span>
                  ) : (
                    <>
                      <span>✓ Create Profile & Launch Workspace</span>
                      <span>→</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
