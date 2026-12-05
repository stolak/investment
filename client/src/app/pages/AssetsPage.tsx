import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import { alertError, alertSuccess } from '../utils/alerts';
import { useAuth } from '../context/AuthContext';

const emptyForm = {
  code: '',
  name: '',
  category_id: '',
  asset_class: 'equity',
  currency: 'NGN',
  isin: '',
  ticker: '',
  exchange: '',
  custodian_name: '',
  face_value: '',
  coupon_rate: '',
  maturity_date: '',
  status: 'active',
  notes: ''
};

function StatusBadge({ value }: { value: string }) {
  if (!value) return <span>—</span>;
  const s = String(value).toLowerCase();
  return (
    <span className={`status-pill status-pill--${s}`}>
      {String(value).replace(/_/g, ' ')}
    </span>
  );
}

export const AssetsPage: React.FC = () => {
  const { can } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [q, setQ] = useState('');

  const load = async () => {
    try {
      const [assets, cats] = await Promise.all([
        api.assets.list(q ? { q } : undefined),
        api.assets.listCategories()
      ]);
      setRows(assets);
      setCategories(cats);
    } catch (e: any) {
      await alertError('Assets', e.message);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm);
  };

  const startEdit = (row: any) => {
    setEditingId(row.id);
    setForm({
      code: row.code || '',
      name: row.name || '',
      category_id: row.category_id || '',
      asset_class: row.asset_class || 'equity',
      currency: row.currency || 'NGN',
      isin: row.isin || '',
      ticker: row.ticker || '',
      exchange: row.exchange || '',
      custodian_name: row.custodian_name || '',
      face_value: row.face_value != null ? String(row.face_value) : '',
      coupon_rate: row.coupon_rate != null ? String(row.coupon_rate) : '',
      maturity_date: row.maturity_date ? String(row.maturity_date).slice(0, 10) : '',
      status: row.status || 'active',
      notes: row.notes || ''
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      category_id: form.category_id || null,
      asset_class: form.asset_class,
      currency: form.currency.trim() || 'NGN',
      isin: form.isin.trim() || undefined,
      ticker: form.ticker.trim() || undefined,
      exchange: form.exchange.trim() || undefined,
      custodian_name: form.custodian_name.trim() || undefined,
      face_value: form.face_value.trim() || null,
      coupon_rate: form.coupon_rate.trim() || null,
      maturity_date: form.maturity_date || null,
      status: form.status,
      notes: form.notes.trim() || undefined
    };
    if (!editingId && form.code.trim()) payload.code = form.code.trim();

    try {
      if (editingId) {
        await api.assets.update(editingId, payload);
        await alertSuccess('Asset updated');
      } else {
        await api.assets.create(payload);
        await alertSuccess('Asset created');
      }
      resetForm();
      await load();
    } catch (err: any) {
      await alertError(editingId ? 'Update failed' : 'Create failed', err.message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div>
        <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
          Asset register
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Instruments by category and asset class.
        </p>
      </div>

      {(can('assets.create') || can('assets.edit')) && (
        <form className="card-surface" style={{ padding: '1.25rem' }} onSubmit={save}>
          <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>
            {editingId ? 'Edit asset' : 'Create asset'}
          </h2>
          <div className="form-grid">
            {!editingId && (
              <label className="field">
                <span>Code (optional)</span>
                <input
                  value={form.code}
                  onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                  placeholder="Auto AST-000001"
                />
              </label>
            )}
            <label className="field">
              <span>Name</span>
              <input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                required
              />
            </label>
            <label className="field">
              <span>Category</span>
              <select
                value={form.category_id}
                onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))}
              >
                <option value="">— None —</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Asset class</span>
              <select
                value={form.asset_class}
                onChange={(e) => setForm((f) => ({ ...f, asset_class: e.target.value }))}
              >
                <option value="equity">Equity</option>
                <option value="bond">Bond</option>
                <option value="fund_unit">Fund unit</option>
                <option value="cash">Cash</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="field">
              <span>Currency</span>
              <input
                value={form.currency}
                onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>ISIN</span>
              <input
                value={form.isin}
                onChange={(e) => setForm((f) => ({ ...f, isin: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Ticker</span>
              <input
                value={form.ticker}
                onChange={(e) => setForm((f) => ({ ...f, ticker: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Exchange</span>
              <input
                value={form.exchange}
                onChange={(e) => setForm((f) => ({ ...f, exchange: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Custodian</span>
              <input
                value={form.custodian_name}
                onChange={(e) => setForm((f) => ({ ...f, custodian_name: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Face value</span>
              <input
                value={form.face_value}
                onChange={(e) => setForm((f) => ({ ...f, face_value: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Coupon rate</span>
              <input
                value={form.coupon_rate}
                onChange={(e) => setForm((f) => ({ ...f, coupon_rate: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Maturity date</span>
              <input
                type="date"
                value={form.maturity_date}
                onChange={(e) => setForm((f) => ({ ...f, maturity_date: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Status</span>
              <select
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="matured">Matured</option>
              </select>
            </label>
            <label className="field" style={{ gridColumn: '1 / -1' }}>
              <span>Notes</span>
              <textarea
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                rows={2}
              />
            </label>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: '1rem' }}>
            <button type="submit" className="btn btn-primary">
              {editingId ? 'Save changes' : 'Create asset'}
            </button>
            {editingId ? (
              <button type="button" className="btn btn-ghost" onClick={resetForm}>
                Cancel
              </button>
            ) : null}
          </div>
        </form>
      )}

      <div className="card-surface" style={{ padding: '1rem' }}>
        <div style={{ display: 'flex', gap: 8, marginBottom: '0.75rem' }}>
          <input
            placeholder="Search assets…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            style={{ maxWidth: 280 }}
          />
          <button type="button" className="btn btn-ghost" onClick={() => void load()}>
            Search
          </button>
        </div>
        <div className="table-wrap">
          <table className="data-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Name</th>
              <th>Class</th>
              <th>Category</th>
              <th>Currency</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{row.code}</td>
                <td>{row.name}</td>
                <td style={{ textTransform: 'capitalize' }}>
                  {String(row.asset_class || '').replace(/_/g, ' ')}
                </td>
                <td>{row.category?.name || '—'}</td>
                <td>{row.currency}</td>
                <td>
                  <StatusBadge value={row.status} />
                </td>
                <td>
                  {can('assets.edit') ? (
                    <button type="button" className="btn btn-ghost" onClick={() => startEdit(row)}>
                      Edit
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
            {!rows.length ? (
              <tr>
                <td colSpan={7} style={{ color: 'var(--ink-muted)' }}>
                  No assets yet.
                </td>
              </tr>
            ) : null}
          </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
