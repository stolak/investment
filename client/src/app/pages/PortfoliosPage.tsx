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

function fmtDate(value: unknown) {
  if (!value) return '—';
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

export const PortfoliosPage: React.FC = () => {
  const { can } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [funds, setFunds] = useState<any[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [detail, setDetail] = useState<any | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const load = async () => {
    try {
      const [portfolios, fundRows] = await Promise.all([
        api.portfolios.list(q ? { q } : undefined),
        can('funds.view') ? api.funds.list() : Promise.resolve([])
      ]);
      setRows(portfolios);
      setFunds(fundRows);
      setDetail((prev: any | null) => {
        if (!prev) return null;
        return portfolios.find((p: any) => p.id === prev.id) ?? prev;
      });
    } catch (e: any) {
      await alertError('Portfolios', e.message);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (!detail && !formOpen) return;
    document.body.classList.add('modal-open');
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (formOpen) closeForm();
      else setDetail(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('modal-open');
      window.removeEventListener('keydown', onKey);
    };
  }, [detail, formOpen]);

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm);
  };

  const closeForm = () => {
    setFormOpen(false);
    resetForm();
  };

  const openCreate = () => {
    setDetail(null);
    resetForm();
    setFormOpen(true);
  };

  const startEdit = (row: any) => {
    setDetail(null);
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
    setFormOpen(true);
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
      setFormOpen(false);
      resetForm();
      await load();
    } catch (err: any) {
      await alertError(editingId ? 'Update failed' : 'Create failed', err.message);
    }
  };

  const canWrite = can('portfolios.create') || can('portfolios.edit');
  const canEdit = can('portfolios.edit');

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div className="page-header-row">
        <div>
          <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
            Portfolios
          </h1>
          <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
            Portfolios optionally linked to a fund. Click a row for details.
          </p>
        </div>
        {canWrite ? (
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            New portfolio
          </button>
        ) : null}
      </div>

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
                <th>Portfolio</th>
                <th>Fund</th>
                <th>Details</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ color: 'var(--ink-muted)' }}>
                    No portfolios yet.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr
                    key={row.id}
                    className="is-clickable"
                    onClick={() => setDetail(row)}
                  >
                    <td>
                      <div className="cell-stack">
                        <span className="cell-stack__primary">{row.code}</span>
                        <span className="cell-stack__secondary">{row.name}</span>
                      </div>
                    </td>
                    <td>
                      {row.fund ? (
                        <div className="cell-stack">
                          <span className="cell-stack__primary">{row.fund.code}</span>
                          <span className="cell-stack__secondary">{row.fund.name}</span>
                        </div>
                      ) : (
                        <span style={{ color: 'var(--ink-muted)' }}>—</span>
                      )}
                    </td>
                    <td>
                      <div className="cell-stack">
                        <span className="cell-stack__primary">{row.base_currency}</span>
                        <span className="cell-stack__secondary">
                          {row.manager_name || 'No manager'}
                          {row.inception_date
                            ? ` · ${fmtDate(row.inception_date)}`
                            : ''}
                        </span>
                      </div>
                    </td>
                    <td>
                      <StatusBadge value={row.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {formOpen ? (
        <div
          className="modal-backdrop modal-backdrop--trade"
          role="presentation"
          onClick={closeForm}
        >
          <div
            className="modal modal--compose"
            role="dialog"
            aria-modal="true"
            aria-labelledby="portfolio-form-title"
            onClick={(e) => e.stopPropagation()}
          >
            <form className="trade-form trade-form--modal" onSubmit={save}>
              <div className="trade-form__header">
                <div>
                  <h2 id="portfolio-form-title" className="trade-form__title">
                    {editingId ? 'Edit portfolio' : 'New portfolio'}
                  </h2>
                  <p className="trade-form__subtitle">
                    Master data for a portfolio account.
                  </p>
                </div>
                <button type="button" className="btn btn-ghost" onClick={closeForm}>
                  Close
                </button>
              </div>

              <div className="trade-form__sections">
                <section className="trade-form__section">
                  <h3 className="trade-form__section-title">Identity</h3>
                  <div className="trade-form__grid trade-form__grid--2">
                    {!editingId ? (
                      <label className="field">
                        <span>Code (optional)</span>
                        <input
                          value={form.code}
                          onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                          placeholder="Auto PRT-000001"
                        />
                      </label>
                    ) : null}
                    <label className="field" style={editingId ? { gridColumn: '1 / -1' } : undefined}>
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
                      <span>Manager</span>
                      <input
                        value={form.manager_name}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, manager_name: e.target.value }))
                        }
                      />
                    </label>
                  </div>
                </section>

                <section className="trade-form__section">
                  <h3 className="trade-form__section-title">
                    Settings
                    <span className="trade-form__currency">
                      {String(form.base_currency || 'NGN').toUpperCase()}
                    </span>
                  </h3>
                  <div className="trade-form__grid trade-form__grid--3">
                    <label className="field">
                      <span>Base currency</span>
                      <input
                        value={form.base_currency}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, base_currency: e.target.value }))
                        }
                      />
                    </label>
                    <label className="field">
                      <span>Inception date</span>
                      <input
                        type="date"
                        value={form.inception_date}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, inception_date: e.target.value }))
                        }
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
                  </div>
                </section>

                <section className="trade-form__section">
                  <h3 className="trade-form__section-title">Description</h3>
                  <label className="field">
                    <span>Notes</span>
                    <textarea
                      value={form.description}
                      onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                      rows={2}
                    />
                  </label>
                </section>
              </div>

              <div className="trade-form__footer">
                <button type="button" className="btn btn-ghost" onClick={closeForm}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingId ? 'Save changes' : 'Create portfolio'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {detail ? (
        <div
          className="modal-backdrop modal-backdrop--trade"
          role="presentation"
          onClick={() => setDetail(null)}
        >
          <div
            className="modal modal--trade"
            role="dialog"
            aria-modal="true"
            aria-labelledby="portfolio-detail-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="trade-modal__hero">
              <div className="trade-modal__top">
                <div className="trade-modal__meta">
                  <StatusBadge value={detail.status} />
                  <span className="trade-modal__code">{detail.code}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: '0.25rem 0.55rem', fontSize: '0.8rem' }}
                  onClick={() => setDetail(null)}
                >
                  Close
                </button>
              </div>

              <h2 id="portfolio-detail-title" className="trade-modal__asset">
                {detail.name || 'Portfolio'}
              </h2>
              <p className="trade-modal__story">
                {detail.base_currency}
                {detail.fund?.code ? ` · ${detail.fund.code}` : ''}
                {detail.inception_date ? ` · ${fmtDate(detail.inception_date)}` : ''}
              </p>

              <div className="trade-modal__amount">
                <span className="trade-modal__amount-label">Manager</span>
                <div className="trade-modal__amount-value" style={{ fontSize: '1.25rem' }}>
                  {detail.manager_name || '—'}
                </div>
              </div>
            </div>

            <div className="trade-modal__body">
              <dl className="trade-modal__rows">
                <div>
                  <dt>Fund</dt>
                  <dd>
                    {detail.fund
                      ? `${detail.fund.code} — ${detail.fund.name}`
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt>Currency</dt>
                  <dd>{detail.base_currency || '—'}</dd>
                </div>
                <div>
                  <dt>Inception</dt>
                  <dd>{fmtDate(detail.inception_date)}</dd>
                </div>
                <div>
                  <dt>Status</dt>
                  <dd>
                    <StatusBadge value={detail.status} />
                  </dd>
                </div>
                {detail.description?.trim() ? (
                  <div>
                    <dt>Description</dt>
                    <dd>{detail.description}</dd>
                  </div>
                ) : null}
              </dl>
            </div>

            <div className="modal__footer trade-modal__footer">
              {canEdit ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => startEdit(detail)}
                >
                  Edit
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};