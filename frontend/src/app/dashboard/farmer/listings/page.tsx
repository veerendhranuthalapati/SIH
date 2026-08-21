'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api } from '@/lib/api';
import { useEffect, useState } from 'react';

const EMPTY_FORM = {
  crop_name: '',
  quantity_kg: '',
  quality_grade: 'A',
  expected_harvest_date: '',
  price_per_kg: '',
  description: '',
};

export default function FarmerListingsPage() {
  const [listings, setListings] = useState<any[]>([]);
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
      setMessage('Listing created');
      setTimeout(() => setMessage(''), 2500);
      refresh();
    } catch (err: any) {
      setError(err.message);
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
      <h1 className="text-2xl font-bold">My Listings</h1>
      <p className="text-gray-600 mt-1">Create and manage your produce listings</p>

      <form onSubmit={createListing} className="mt-6 card grid md:grid-cols-3 gap-3">
        <input className="input" placeholder="Crop name *" required value={form.crop_name} onChange={(e) => setForm({ ...form, crop_name: e.target.value })} />
        <input className="input" type="number" placeholder="Quantity (kg) *" required min={1} value={form.quantity_kg} onChange={(e) => setForm({ ...form, quantity_kg: e.target.value })} />
        <select className="input" value={form.quality_grade} onChange={(e) => setForm({ ...form, quality_grade: e.target.value })}>
          <option value="A">Grade A</option>
          <option value="B">Grade B</option>
          <option value="C">Grade C</option>
        </select>
        <input className="input" type="date" required value={form.expected_harvest_date} onChange={(e) => setForm({ ...form, expected_harvest_date: e.target.value })} />
        <input className="input" type="number" step="0.5" placeholder="Asking price ₹/kg" value={form.price_per_kg} onChange={(e) => setForm({ ...form, price_per_kg: e.target.value })} />
        <input className="input" placeholder="Description (optional)" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <button className="btn-primary md:col-span-3" type="submit">Create Listing</button>
        {error && <p className="text-red-600 text-sm md:col-span-3">{error}</p>}
        {message && <p className="text-kisan-700 text-sm md:col-span-3">{message}</p>}
      </form>

      <div className="mt-8 space-y-3">
        {listings.map((l) => (
          <div key={l.id} className="card">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div>
                <p className="font-semibold">
                  {l.crop_name} — {l.quantity_kg} kg
                  {!l.is_available && <span className="badge bg-gray-100 text-gray-500 ml-2">Unavailable</span>}
                </p>
                <p className="text-sm text-gray-500">Grade {l.quality_grade} · ₹{l.price_per_kg ?? '—'}/kg · Harvest {new Date(l.expected_harvest_date).toLocaleDateString()}</p>
              </div>
              <div className="flex gap-2">
                {editing === l.id ? (
                  <>
                    <input className="input w-24" type="number" step="0.5" value={editForm.price_per_kg} onChange={(e) => setEditForm({ ...editForm, price_per_kg: e.target.value })} placeholder="₹/kg" />
                    <input className="input w-28" type="number" value={editForm.quantity_kg} onChange={(e) => setEditForm({ ...editForm, quantity_kg: e.target.value })} placeholder="Qty kg" />
                    <button className="btn-primary text-sm" onClick={() => saveEdit(l.id)}>Save</button>
                    <button className="btn-secondary text-sm" onClick={() => setEditing(null)}>Cancel</button>
                  </>
                ) : (
                  <>
                    <button
                      className="btn-secondary text-sm"
                      onClick={() => { setEditing(l.id); setEditForm({ price_per_kg: String(l.price_per_kg ?? ''), quantity_kg: String(l.quantity_kg) }); }}
                    >
                      Edit
                    </button>
                    <button className="btn-secondary text-sm" onClick={() => toggleAvailability(l)}>
                      {l.is_available ? 'Mark Unavailable' : 'Mark Available'}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        ))}
        {listings.length === 0 && <p className="text-gray-500">No listings yet. Create one above.</p>}
      </div>
    </DashboardLayout>
  );
}
