'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import Link from 'next/link';
import { useEffect, useState } from 'react';

const CROP_ICONS: Record<string, string> = {
  tomato: '🍅',
  tomatoes: '🍅',
  onion: '🧅',
  onions: '🧅',
  potato: '🥔',
  potatoes: '🥔',
  chili: '🌶️',
  carrot: '🥕',
  rice: '🌾',
  wheat: '🌾',
};

const EMPTY_FORM = {
  crop_name: '',
  quantity_kg: '',
  quality_grade: 'A',
  expected_harvest_date: '',
  price_per_kg: '',
  description: '',
};

export default function FarmerListingsPage() {
  const { t } = useI18n();
  const [listings, setListings] = useState<any[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const [editForm, setEditForm] = useState({ price_per_kg: '', quantity_kg: '' });

  useEffect(() => {
    refresh();
  }, []);

  function refresh() {
    api.myListings().then(setListings).catch(() => {});
  }

  async function createListing(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await api.createListing({
        crop_name: form.crop_name,
        quantity_kg: Number(form.quantity_kg),
        quality_grade: form.quality_grade,
        expected_harvest_date: new Date(form.expected_harvest_date).toISOString(),
        price_per_kg: form.price_per_kg ? Number(form.price_per_kg) : null,
        description: form.description || null,
      });
      setForm({ ...EMPTY_FORM });
      setShowAddForm(false);
      setMessage(t('listingCreated') || 'Produce listing added successfully!');
      setTimeout(() => setMessage(''), 3000);
      refresh();
    } catch (err: any) {
      setError(err.message || 'Failed to create listing');
    }
  }

  async function saveEdit(id: number) {
    try {
      await api.updateListing(id, {
        price_per_kg: editForm.price_per_kg ? Number(editForm.price_per_kg) : null,
        quantity_kg: editForm.quantity_kg ? Number(editForm.quantity_kg) : undefined,
      });
      setEditing(null);
      refresh();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function toggleAvailability(l: any) {
    await api.updateListing(l.id, { is_available: !l.is_available });
    refresh();
  }

  return (
    <DashboardLayout>
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-charcoal-900/10">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-forest-700">📦 Inventory & Harvests</span>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-charcoal-900 mt-0.5">
            {t('myProduce') || 'My Produce Inventory'}
          </h1>
          <p className="text-xs sm:text-sm text-charcoal-500 mt-0.5">
            Manage your crop listings, track reserved bulk orders, and find the best market.
          </p>
        </div>

        <button
          onClick={() => setShowAddForm((s) => !s)}
          className="bg-forest-900 hover:bg-forest-800 text-gold-300 font-bold px-4 py-2.5 rounded-xl shadow-md transition active:scale-95 text-sm flex items-center gap-2"
        >
          <span>{showAddForm ? '✕ Close' : '+ Add New Produce'}</span>
        </button>
      </div>

      {message && (
        <div className="mt-4 p-3 rounded-xl bg-leaf-50 border border-leaf-300 text-leaf-900 text-sm font-semibold flex items-center gap-2 animate-rise">
          <span>✅</span> {message}
        </div>
      )}

      {/* Add Produce Form Drawer */}
      {showAddForm && (
        <div className="mt-6 rounded-2xl border border-forest-800/30 bg-white p-6 shadow-panel animate-rise">
          <h2 className="text-lg font-black text-charcoal-900 mb-4 flex items-center gap-2">
            <span>🌱</span> Add New Harvest Listing
          </h2>
          <form onSubmit={createListing} className="grid sm:grid-cols-2 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-charcoal-700 uppercase tracking-wider mb-1">
                {t('crop')} *
              </label>
              <input
                className="input"
                placeholder="e.g. Tomato, Onion, Potato"
                required
                value={form.crop_name}
                onChange={(e) => setForm({ ...form, crop_name: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-charcoal-700 uppercase tracking-wider mb-1">
                {t('quantityKg')} *
              </label>
              <input
                className="input"
                type="number"
                placeholder="e.g. 1500"
                required
                min={1}
                value={form.quantity_kg}
                onChange={(e) => setForm({ ...form, quantity_kg: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-charcoal-700 uppercase tracking-wider mb-1">
                {t('grade')} *
              </label>
              <select
                className="input"
                value={form.quality_grade}
                onChange={(e) => setForm({ ...form, quality_grade: e.target.value })}
              >
                <option value="A">Grade A (Premium)</option>
                <option value="B">Grade B (Standard)</option>
                <option value="C">Grade C (Processing)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-charcoal-700 uppercase tracking-wider mb-1">
                {t('harvestDate')} *
              </label>
              <input
                className="input"
                type="date"
                required
                value={form.expected_harvest_date}
                onChange={(e) => setForm({ ...form, expected_harvest_date: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-charcoal-700 uppercase tracking-wider mb-1">
                Expected Price (₹/kg)
              </label>
              <input
                className="input"
                type="number"
                step="0.5"
                placeholder="e.g. 24.0"
                value={form.price_per_kg}
                onChange={(e) => setForm({ ...form, price_per_kg: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-charcoal-700 uppercase tracking-wider mb-1">
                Notes / Variety
              </label>
              <input
                className="input"
                placeholder="e.g. Hybrid, Farm-fresh"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>

            <div className="sm:col-span-2 md:col-span-3 flex justify-end gap-3 mt-2">
              <button
                type="button"
                className="btn-secondary text-sm"
                onClick={() => setShowAddForm(false)}
              >
                Cancel
              </button>
              <button className="btn-primary text-sm shadow-md" type="submit">
                ✓ Save Produce Listing
              </button>
            </div>

            {error && <p className="text-red-600 text-xs font-semibold sm:col-span-3">{error}</p>}
          </form>
        </div>
      )}

      {/* Produce Cards Grid */}
      <div className="mt-6 grid sm:grid-cols-2 gap-5">
        {listings.map((l) => {
          const icon = CROP_ICONS[l.crop_name.toLowerCase()] || '🌾';
          const availableKg = Math.max(0, (l.quantity_kg || 0) - (l.reserved_quantity_kg || 0));
          const isAvailable = l.is_available && availableKg > 0;

          return (
            <div
              key={l.id}
              className="rounded-2xl border border-charcoal-900/10 bg-white p-6 shadow-panel flex flex-col justify-between hover:border-forest-400/50 transition-all"
            >
              <div>
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-charcoal-900/10">
                  <div className="flex items-center gap-3">
                    <span className="text-3xl sm:text-4xl">{icon}</span>
                    <div>
                      <h3 className="text-xl font-black text-charcoal-900 uppercase tracking-tight">
                        {l.crop_name}
                      </h3>
                      <p className="text-xs font-semibold text-charcoal-500">
                        Harvest: {new Date(l.expected_harvest_date).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <span className={`text-xs font-bold px-2.5 py-1 rounded-full uppercase tracking-wider ${
                    isAvailable ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
                  }`}>
                    {isAvailable ? 'Available' : 'Committed / Closed'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 mt-4 p-3.5 rounded-xl bg-[#fcfaf6] border border-charcoal-900/5">
                  <div>
                    <p className="text-[11px] font-semibold text-charcoal-400">Total Harvest</p>
                    <p className="text-xl font-black text-charcoal-900 num mt-0.5">
                      {Number(l.quantity_kg).toLocaleString()} <span className="text-xs font-bold text-charcoal-500">kg</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-charcoal-400">Quality Grade</p>
                    <p className="text-lg font-bold text-forest-800 mt-0.5">
                      Grade {l.quality_grade}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-charcoal-400">Available Stock</p>
                    <p className="text-lg font-black text-leaf-700 num mt-0.5">
                      {Number(availableKg).toLocaleString()} kg
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-charcoal-400">Asking Price</p>
                    <p className="text-lg font-bold text-charcoal-900 num mt-0.5">
                      {l.price_per_kg ? `₹${l.price_per_kg}/kg` : 'Market Price'}
                    </p>
                  </div>
                </div>

                {l.reserved_quantity_kg > 0 && (
                  <div className="mt-3 text-xs bg-amber-50 border border-amber-200 rounded-lg p-2 text-amber-900 font-medium flex items-center justify-between">
                    <span>🔒 {l.reserved_quantity_kg} kg committed to B2B supply</span>
                    <span className="font-bold">{availableKg} kg unreserved</span>
                  </div>
                )}
              </div>

              <div className="mt-5 pt-4 border-t border-charcoal-900/10 flex flex-wrap items-center justify-between gap-2">
                <Link
                  href={`/dashboard/farmer/market-opportunities?listing=${l.id}`}
                  className="bg-forest-900 hover:bg-forest-800 text-gold-300 font-bold px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition active:scale-95 shadow-sm"
                >
                  📍 {t('navMarketIntel') || 'Best Market'}
                </Link>

                <div className="flex items-center gap-2">
                  {editing === l.id ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        className="input !py-1 !px-2 w-20 text-xs"
                        type="number"
                        step="0.5"
                        value={editForm.price_per_kg}
                        onChange={(e) => setEditForm({ ...editForm, price_per_kg: e.target.value })}
                        placeholder="₹/kg"
                      />
                      <input
                        className="input !py-1 !px-2 w-20 text-xs"
                        type="number"
                        value={editForm.quantity_kg}
                        onChange={(e) => setEditForm({ ...editForm, quantity_kg: e.target.value })}
                        placeholder="Qty"
                      />
                      <button className="btn-primary !py-1 !px-2 text-xs" onClick={() => saveEdit(l.id)}>
                        ✓
                      </button>
                      <button className="btn-secondary !py-1 !px-2 text-xs" onClick={() => setEditing(null)}>
                        ✕
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        className="btn-secondary !py-1.5 !px-2.5 text-xs"
                        onClick={() => {
                          setEditing(l.id);
                          setEditForm({ price_per_kg: String(l.price_per_kg ?? ''), quantity_kg: String(l.quantity_kg) });
                        }}
                      >
                        ✏️ Edit
                      </button>
                      <button
                        className="btn-secondary !py-1.5 !px-2.5 text-xs text-charcoal-600"
                        onClick={() => toggleAvailability(l)}
                      >
                        {l.is_available ? 'Pause' : 'Activate'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {listings.length === 0 && (
          <div className="sm:col-span-2 p-8 text-center bg-white rounded-2xl border border-charcoal-900/10">
            <p className="text-3xl mb-2">🌾</p>
            <h3 className="font-bold text-charcoal-900">No active produce listings</h3>
            <p className="text-xs text-charcoal-500 mt-1">Add your ready harvest to get AI selling recommendations.</p>
            <button
              onClick={() => setShowAddForm(true)}
              className="btn-primary text-xs mt-4"
            >
              + Add Produce Listing
            </button>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
