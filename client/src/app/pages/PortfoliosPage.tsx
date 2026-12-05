import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import { alertError, alertSuccess } from '../utils/alerts';
import { useAuth } from '../context/AuthContext';

const emptyForm = {
  code: '',
  name: '',
  fund_id: '',
  base_currency: 'NGN',
  status: 'active',
  description: '',
  inception_date: '',
  manager_name: ''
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

export const PortfoliosPage: React.FC = () => {
  const { can } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [funds, setFunds] = useState<any[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [q, setQ] = useState('');

  const load = async () => {
    try {
      const [portfolios, fundRows] = await Promise.all([
        api.portfolios.list(q ? { q } : undefined),
        can('funds.view') ? api.funds.list() : Promise.resolve([])
      ]);
      setRows(portfolios);
      setFunds(fundRows);
    } catch (e: any) {
      await alertError('Portfolios', e.message);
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
      fund_id: row.fund_id || '',
      base_currency: row.base_currency || 'NGN',
      status: row.status || 'active',
      description: row.description || '',
      inception_date: row.inception_date ? String(row.inception_date).slice(0, 10) : '',
      manager_name: row.manager_name || ''
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      fund_id: form.fund_id || null,
      base_currency: form.base_currency.trim() || 'NGN',
      status: form.status,
      description: form.description.trim() || undefined,
      inception_date: form.inception_date || undefined,
      manager_name: form.manager_name.trim() || undefined
    };
    if (!editingId && form.code.trim()) payload.code = form.code.trim();

    try {
      if (editingId) {
        await api.portfolios.update(editingId, payload);
        await alertSuccess('Portfolio updated');
      } else {
        await api.portfolios.create(payload);
        await alertSuccess('Portfolio created');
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
          Portfolios
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Portfolios optionally linked to a fund.
        </p>
      </div>

      {(can('portfolios.create') || can('portfolios.edit')) && (
        <form className="card-surface" style={{ padding: '1.25rem' }} onSubmit={save}>
          <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>
            {editingId ? 'Edit portfolio' : 'Create portfolio'}
          </h2>
          <div className="form-grid">
            {!editingId && (
              <label className="field">
                <span>Code (optional)</span>
                <input
                  value={form.code}
                  onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                  placeholder="Auto PRT-000001"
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
              <span>Fund (optional)</span>
              <select
                value={form.fund_id}
                onChange={(e) => setForm((f) => ({ ...f, fund_id: e.target.value }))}
              >
                <option value="">— None —</option>
                {funds.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.code} — {f.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Base currency</span>
              <input
                value={form.base_currency}
                onChange={(e) => setForm((f) => ({ ...f, base_currency: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Manager</span>
              <input
                value={form.manager_name}
                onChange={(e) => setForm((f) => ({ ...f, manager_name: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Inception date</span>
              <input
                type="date"
                value={form.inception_date}
                onChange={(e) => setForm((f) => ({ ...f, inception_date: e.target.value }))}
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
                <option value="closed">Closed</option>
              </select>
            </label>
            <label className="field" style={{ gridColumn: '1 / -1' }}>
              <span>Description</span>
              <textarea
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                rows={2}
              />
            </label>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: '1rem' }}>
            <button type="submit" className="btn btn-primary">
              {editingId ? 'Save changes' : 'Create portfolio'}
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
            placeholder="Search portfolios…"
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
              <th>Fund</th>
              <th>Currency</th>
              <th>Manager</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{row.code}</td>
                <td>{row.name}</td>
                <td>
                  {row.fund ? `${row.fund.code} — ${row.fund.name}` : '—'}
                </td>
                <td>{row.base_currency}</td>
                <td>{row.manager_name || '—'}</td>
                <td>
                  <StatusBadge value={row.status} />
                </td>
                <td>
                  {can('portfolios.edit') ? (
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
                  No portfolios yet.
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
