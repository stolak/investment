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

function fmtAssetClass(value: unknown) {
  if (!value) return '—';
  return String(value).replace(/_/g, ' ');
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

function instrumentLabel(row: any) {
  const parts = [row.ticker, row.isin].filter(Boolean);
  return parts.length ? parts.join(' · ') : '—';
}

export const AssetsPage: React.FC = () => {
  const { can } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [detail, setDetail] = useState<any | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const load = async () => {
    try {
      const [assets, cats] = await Promise.all([
        api.assets.list(q ? { q } : undefined),
        api.assets.listCategories()
      ]);
      setRows(assets);
      setCategories(cats);
      setDetail((prev: any | null) => {
        if (!prev) return null;
        return assets.find((a: any) => a.id === prev.id) ?? prev;
      });
    } catch (e: any) {
      await alertError('Assets', e.message);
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

  const fillFormFromRow = (row: any) => {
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
  };

  const startEdit = (row: any) => {
    setDetail(null);
    fillFormFromRow(row);
    setFormOpen(true);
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
      setFormOpen(false);
      resetForm();
      await load();
    } catch (err: any) {
      await alertError(editingId ? 'Update failed' : 'Create failed', err.message);
    }
  };

  const canWrite = can('assets.create') || can('assets.edit');
  const canEdit = can('assets.edit');

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div className="page-header-row">
        <div>
          <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
            Asset register
          </h1>
          <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
            Instruments by category and asset class. Click a row for details.
          </p>
        </div>
        {canWrite ? (
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            New asset
          </button>
        ) : null}
      </div>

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
                <th>Asset</th>
                <th>Class</th>
                <th>Instrument</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ color: 'var(--ink-muted)' }}>
                    No assets yet.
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
                      <div className="cell-stack">
                        <span className="cell-stack__primary" style={{ textTransform: 'capitalize' }}>
                          {fmtAssetClass(row.asset_class)}
                        </span>
                        <span className="cell-stack__secondary">
                          {row.category?.name || 'No category'}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="cell-stack">
                        <span className="cell-stack__primary">{row.currency || '—'}</span>
                        <span className="cell-stack__secondary">{instrumentLabel(row)}</span>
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
            aria-labelledby="asset-form-title"
            onClick={(e) => e.stopPropagation()}
          >
            <form className="trade-form trade-form--modal" onSubmit={save}>
              <div className="trade-form__header">
                <div>
                  <h2 id="asset-form-title" className="trade-form__title">
                    {editingId ? 'Edit asset' : 'New asset'}
                  </h2>
                  <p className="trade-form__subtitle">
                    Register an instrument in the asset master.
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
                          placeholder="Auto AST-000001"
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
                  </div>
                </section>

                <section className="trade-form__section">
                  <h3 className="trade-form__section-title">
                    Instrument
                    <span className="trade-form__currency">
                      {String(form.currency || 'NGN').toUpperCase()}
                    </span>
                  </h3>
                  <div className="trade-form__grid trade-form__grid--3">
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
                    <label className="field" style={{ gridColumn: 'span 2' }}>
                      <span>Custodian</span>
                      <input
                        value={form.custodian_name}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, custodian_name: e.target.value }))
                        }
                      />
                    </label>
                  </div>
                </section>

                <section className="trade-form__section">
                  <h3 className="trade-form__section-title">Fixed income (optional)</h3>
                  <div className="trade-form__grid trade-form__grid--3">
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
                        onChange={(e) =>
                          setForm((f) => ({ ...f, maturity_date: e.target.value }))
                        }
                      />
                    </label>
                  </div>
                </section>

                <section className="trade-form__section">
                  <h3 className="trade-form__section-title">Notes</h3>
                  <label className="field">
                    <span>Notes</span>
                    <textarea
                      value={form.notes}
                      onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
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
                  {editingId ? 'Save changes' : 'Create asset'}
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
            aria-labelledby="asset-detail-title"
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

              <h2 id="asset-detail-title" className="trade-modal__asset">
                {detail.name || 'Asset'}
              </h2>
              <p className="trade-modal__story">
                <span style={{ textTransform: 'capitalize' }}>
                  {fmtAssetClass(detail.asset_class)}
                </span>
                {' · '}
                {detail.currency}
                {detail.category?.name ? ` · ${detail.category.name}` : ''}
                {detail.exchange ? ` · ${detail.exchange}` : ''}
              </p>

              <div className="trade-modal__amount">
                <span className="trade-modal__amount-label">Identifier</span>
                <div className="trade-modal__amount-value" style={{ fontSize: '1.25rem' }}>
                  {instrumentLabel(detail)}
                </div>
              </div>
            </div>

            <div className="trade-modal__body">
              <dl className="trade-modal__rows">
                <div>
                  <dt>Category</dt>
                  <dd>
                    {detail.category
                      ? `${detail.category.code} — ${detail.category.name}`
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt>Asset class</dt>
                  <dd style={{ textTransform: 'capitalize' }}>{fmtAssetClass(detail.asset_class)}</dd>
                </div>
                <div>
                  <dt>Currency</dt>
                  <dd>{detail.currency || '—'}</dd>
                </div>
                <div>
                  <dt>ISIN</dt>
                  <dd>{detail.isin || '—'}</dd>
                </div>
                <div>
                  <dt>Ticker</dt>
                  <dd>{detail.ticker || '—'}</dd>
                </div>
                <div>
                  <dt>Exchange</dt>
                  <dd>{detail.exchange || '—'}</dd>
                </div>
                <div>
                  <dt>Custodian</dt>
                  <dd>{detail.custodian_name || '—'}</dd>
                </div>
                <div>
                  <dt>Face value</dt>
                  <dd>{detail.face_value != null && detail.face_value !== '' ? detail.face_value : '—'}</dd>
                </div>
                <div>
                  <dt>Coupon rate</dt>
                  <dd>
                    {detail.coupon_rate != null && detail.coupon_rate !== '' ? detail.coupon_rate : '—'}
                  </dd>
                </div>
                <div>
                  <dt>Maturity</dt>
                  <dd>{fmtDate(detail.maturity_date)}</dd>
                </div>
                <div>
                  <dt>Status</dt>
                  <dd>
                    <StatusBadge value={detail.status} />
                  </dd>
                </div>
                {detail.notes?.trim() ? (
                  <div>
                    <dt>Notes</dt>
                    <dd>{detail.notes}</dd>
                  </div>
                ) : null}
              </dl>
            </div>

            <div className="modal__footer trade-modal__footer">
              {canEdit ? (
                <button type="button" className="btn btn-primary" onClick={() => startEdit(detail)}>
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