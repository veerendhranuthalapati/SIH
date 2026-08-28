'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { getCropMedia } from '@/lib/cropImages';
import Link from 'next/link';
import { useEffect, useState } from 'react';

const EMPTY_FORM = {
  crop_name: 'Tomato',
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
  const [deletingId, setDeletingId] = useState<number | null>(null);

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

  async function deleteCrop(id: number, cropName: string) {
    if (!confirm(`Are you sure you want to delete this ${cropName} listing from your farm produce?`)) return;
    setDeletingId(id);
    setError('');
    try {
      await api.deleteListing(id);
      setMessage(`✓ ${cropName} listing removed successfully.`);
      setTimeout(() => setMessage(''), 3000);
      refresh();
    } catch (err: any) {
      setError(err.message || 'Failed to delete listing. Ensure no active B2B commitments exist.');
    } finally {
      setDeletingId(null);
    }
  }

  async function toggleAvailability(l: any) {
    await api.updateListing(l.id, { is_available: !l.is_available });
    refresh();
  }

  return (
    <DashboardLayout>
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-stone-200">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100/80 text-emerald-950 text-xs font-bold shadow-sm">
            <span>📦</span>
            <span>Produce Inventory & Harvest Records</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-stone-900 mt-1">
            {t('myProduce') || 'My Farm Produce'}
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
            Manage your crop listings, committed bulk inventory, asking prices, and remove past harvests.
          </p>
        </div>

        <button
          onClick={() => setShowAddForm((s) => !s)}
          className="bg-emerald-900 hover:bg-emerald-800 text-amber-300 font-bold px-5 py-2.5 rounded-2xl shadow-md transition active:scale-95 text-sm flex items-center gap-2"
        >
          <span>{showAddForm ? '✕ Close Form' : '+ Add New Harvest'}</span>
        </button>
      </div>

      {message && (
        <div className="mt-4 p-3 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs font-bold flex items-center gap-2 animate-rise">
          <span>✅</span> {message}
        </div>
      )}

      {error && (
        <div className="mt-4 p-3 rounded-2xl bg-rose-50 border border-rose-300 text-rose-950 text-xs font-bold flex items-center gap-2 animate-rise">
          <span>⚠️</span> {error}
        </div>
      )}

      {/* Add Produce Form Drawer */}
      {showAddForm && (
        <div className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-panel animate-rise">
          <h2 className="text-lg font-black text-stone-900 mb-4 flex items-center gap-2">
            <span>🌱</span> Add New Harvest Listing
          </h2>
          <form onSubmit={createListing} className="grid sm:grid-cols-2 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                {t('crop')} *
              </label>
              <select
                className="input"
                value={form.crop_name}
                onChange={(e) => setForm({ ...form, crop_name: e.target.value })}
              >
                <option value="Tomato">🍅 Tomato</option>
                <option value="Onion">🧅 Onion</option>
                <option value="Potato">🥔 Potato</option>
                <option value="Rice">🌾 Rice / Paddy</option>
                <option value="Wheat">🌾 Wheat</option>
                <option value="Chili">🌶️ Green Chili</option>
                <option value="Carrot">🥕 Carrot</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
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
              <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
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
              <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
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
              <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                Asking Price (₹/kg)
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
              <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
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
          </form>
        </div>
      )}

      {/* Produce Cards Grid with Photographic Thumbnails & Delete Option */}
      <div className="mt-6 grid sm:grid-cols-2 gap-5">
        {listings.map((l) => {
          const media = getCropMedia(l.crop_name);
          const availableKg = Math.max(0, (l.quantity_kg || 0) - (l.reserved_quantity_kg || 0));
          const isAvailable = l.is_available && availableKg > 0;

          return (
            <div
              key={l.id}
              className="rounded-3xl border border-stone-200 bg-white overflow-hidden shadow-panel flex flex-col justify-between hover:shadow-lg transition-all"
            >
              <div>
                {/* Visual Header Image */}
                <div className="relative h-36 w-full bg-stone-100 overflow-hidden">
                  <img
                    src={media.photo}
                    alt={l.crop_name}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                  <div className="absolute top-3 right-3 flex items-center gap-2">
                    <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-white/90 backdrop-blur-md text-stone-900 shadow-sm">
                      Grade {l.quality_grade}
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                      isAvailable ? 'bg-emerald-500 text-white' : 'bg-stone-500 text-white'
                    }`}>
                      {isAvailable ? 'Active' : 'Closed'}
                    </span>
                  </div>

                  <div className="absolute bottom-3 left-4 right-4 text-white">
                    <h3 className="text-2xl font-black uppercase tracking-tight flex items-center gap-2">
                      <span>{media.emoji}</span> {l.crop_name}
                    </h3>
                    <p className="text-xs text-stone-300">
                      Harvest Date: {new Date(l.expected_harvest_date).toLocaleDateString()}
                    </p>
                  </div>
                </div>

                <div className="p-5">
                  <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-stone-50 border border-stone-200/60 text-xs">
                    <div>
                      <p className="text-[11px] font-bold text-stone-400 uppercase">Total Harvest</p>
                      <p className="text-xl font-black text-stone-900 num mt-0.5">
                        {Number(l.quantity_kg).toLocaleString()} <span className="text-xs font-bold text-stone-500">kg</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-stone-400 uppercase">Asking Price</p>
                      <p className="text-lg font-bold text-stone-900 num mt-0.5">
                        {l.price_per_kg ? `₹${l.price_per_kg}/kg` : 'Market Rate'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-stone-400 uppercase">Available Stock</p>
                      <p className="text-base font-black text-emerald-700 num mt-0.5">
                        {Number(availableKg).toLocaleString()} kg
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-stone-400 uppercase">Committed B2B</p>
                      <p className="text-base font-bold text-amber-800 num mt-0.5">
                        {l.reserved_quantity_kg || 0} kg
                      </p>
                    </div>
                  </div>

                  {l.reserved_quantity_kg > 0 && (
                    <div className="mt-3 text-xs bg-amber-50 border border-amber-200 rounded-xl p-2 text-amber-900 font-medium">
                      🔒 {l.reserved_quantity_kg} kg committed to active B2B supply plan
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Actions Bar with Delete Crop Button */}
              <div className="p-5 pt-0 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-4">
                <Link
                  href={`/dashboard/farmer/market-opportunities?listing=${l.id}`}
                  className="bg-emerald-900 hover:bg-emerald-800 text-amber-300 font-bold px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition active:scale-95 shadow-sm"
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
                        className="btn-secondary !py-1.5 !px-2.5 text-xs text-stone-700"
                        onClick={() => {
                          setEditing(l.id);
                          setEditForm({ price_per_kg: String(l.price_per_kg ?? ''), quantity_kg: String(l.quantity_kg) });
                        }}
                      >
                        ✏️ Edit
                      </button>
                      <button
                        className="btn-secondary !py-1.5 !px-2.5 text-xs text-stone-600"
                        onClick={() => toggleAvailability(l)}
                      >
                        {l.is_available ? 'Pause' : 'Activate'}
                      </button>
                      <button
                        disabled={deletingId === l.id}
                        className="btn-secondary !py-1.5 !px-2.5 text-xs text-rose-600 hover:bg-rose-50 hover:border-rose-300 transition"
                        title="Delete Crop Listing"
                        onClick={() => deleteCrop(l.id, l.crop_name)}
                      >
                        🗑️ Delete
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {listings.length === 0 && (
          <div className="sm:col-span-2 p-12 text-center bg-white rounded-3xl border border-stone-200">
            <p className="text-4xl mb-2">🌾</p>
            <h3 className="font-bold text-stone-900">No active produce listings</h3>
            <p className="text-xs text-stone-500 mt-1 max-w-sm mx-auto">
              Add your ready harvest to start receiving AI selling recommendations and bulk buyer offers.
            </p>
            <button
              onClick={() => setShowAddForm(true)}
              className="btn-primary text-xs mt-4 shadow-md"
            >
              + Add Produce Harvest
            </button>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
