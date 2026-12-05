import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import { alertError, alertSuccess } from '../utils/alerts';
import { useAuth } from '../context/AuthContext';

const emptyForm = {
  code: '',
  name: '',
  strategy: '',
  base_currency: 'NGN',
  inception_date: '',
  status: 'active',
  description: ''
};

function StatusBadge({ value }: { value: string }) {
  const color =
    value === 'active'
      ? 'var(--ok)'
      : value === 'draft' || value === 'suspended'
        ? 'var(--warn)'
        : 'var(--ink-muted)';
  return (
    <span style={{ color, fontWeight: 600, textTransform: 'capitalize' }}>
      {String(value || '—').replace(/_/g, ' ')}
    </span>
  );
}

export const FundsPage: React.FC = () => {
  const { can } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [q, setQ] = useState('');

  const load = async () => {
    try {
      setRows(await api.funds.list(q ? { q } : undefined));
    } catch (e: any) {
      await alertError('Funds', e.message);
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
      strategy: row.strategy || '',
      base_currency: row.base_currency || 'NGN',
      inception_date: row.inception_date ? String(row.inception_date).slice(0, 10) : '',
      status: row.status || 'active',
      description: row.description || ''
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      strategy: form.strategy.trim() || undefined,
      base_currency: form.base_currency.trim() || 'NGN',
      inception_date: form.inception_date || undefined,
      status: form.status,
      description: form.description.trim() || undefined
    };
    if (!editingId && form.code.trim()) payload.code = form.code.trim();

    try {
      if (editingId) {
        await api.funds.update(editingId, payload);
        await alertSuccess('Fund updated');
      } else {
        await api.funds.create(payload);
        await alertSuccess('Fund created');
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
          Funds
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Fund masters with strategy, currency, and lifecycle status.
        </p>
      </div>

      {(can('funds.create') || can('funds.edit')) && (
        <form className="card-surface" style={{ padding: '1.25rem' }} onSubmit={save}>
          <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>
            {editingId ? 'Edit fund' : 'Create fund'}
          </h2>
          <div className="form-grid">
            {!editingId && (
              <label className="field">
                <span>Code (optional)</span>
                <input
                  value={form.code}
                  onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                  placeholder="Auto FND-000001"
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
              <span>Strategy</span>
              <input
                value={form.strategy}
                onChange={(e) => setForm((f) => ({ ...f, strategy: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Base currency</span>
              <input
                value={form.base_currency}
                onChange={(e) => setForm((f) => ({ ...f, base_currency: e.target.value }))}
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
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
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
              {editingId ? 'Save changes' : 'Create fund'}
            </button>
            {editingId ? (
              <button type="button" className="btn btn-ghost" onClick={resetForm}>
                Cancel
              </button>
            ) : null}
          </div>
        </form>
      )}

      <div className="card-surface" style={{ padding: '1rem', overflowX: 'auto' }}>
        <div style={{ display: 'flex', gap: 8, marginBottom: '0.75rem' }}>
          <input
            placeholder="Search funds…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            style={{ maxWidth: 280 }}
          />
          <button type="button" className="btn btn-ghost" onClick={() => void load()}>
            Search
          </button>
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Name</th>
              <th>Strategy</th>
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
                <td>{row.strategy || '—'}</td>
                <td>{row.base_currency}</td>
                <td>
                  <StatusBadge value={row.status} />
                </td>
                <td>
                  {can('funds.edit') ? (
                    <button type="button" className="btn btn-ghost" onClick={() => startEdit(row)}>
                      Edit
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
            {!rows.length ? (
              <tr>
                <td colSpan={6} style={{ color: 'var(--ink-muted)' }}>
                  No funds yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
};
