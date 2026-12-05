import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import { alertError, alertSuccess } from '../utils/alerts';
import { useAuth } from '../context/AuthContext';
import { ROUTES, setRouteInLocation } from '../routes';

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
  if (!value) return <span>—</span>;
  const s = String(value).toLowerCase();
  return (
    <span className={`status-pill status-pill--${s}`}>
      {String(value).replace(/_/g, ' ')}
    </span>
  );
}

function fmt(n: unknown, digits = 2) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  return v.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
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

type Props = {
  detailId?: string | null;
};

export const FundsPage: React.FC<Props> = ({ detailId }) => {
  const { can } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [hub, setHub] = useState<{
    fund: any;
    unitPrice: any | null;
    holders: any[];
    subscriptions: any[];
    redemptions: any[];
    portfolios: any[];
  } | null>(null);
  const [hubLoading, setHubLoading] = useState(false);
  const [hubTab, setHubTab] = useState<'overview' | 'holders' | 'dealing' | 'portfolios'>('overview');
  const [detail, setDetail] = useState<any | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const load = async () => {
    try {
      const list = await api.funds.list(q ? { q } : undefined);
      setRows(list);
      setDetail((prev: any | null) => {
        if (!prev) return null;
        return list.find((f: any) => f.id === prev.id) ?? prev;
      });
    } catch (e: any) {
      await alertError('Funds', e.message);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (!detailId) {
      setHub(null);
      return;
    }
    let cancelled = false;
    (async () => {
      setHubLoading(true);
      try {
        const [fund, priceRes, holders, subscriptions, redemptions, portfolios] = await Promise.all([
          api.funds.get(detailId),
          can('unit_pricing.view') || can('subscriptions.view')
            ? api.unitPrices.forFund(detailId).catch(() => ({ unit_price: null }))
            : Promise.resolve({ unit_price: null }),
          can('investors.view')
            ? api.unitHolders.listAll({ fund_id: detailId }).catch(() => [])
            : Promise.resolve([]),
          can('subscriptions.view')
            ? api.subscriptions.list({ fund_id: detailId }).catch(() => [])
            : Promise.resolve([]),
          can('redemptions.view')
            ? api.redemptions.list({ fund_id: detailId }).catch(() => [])
            : Promise.resolve([]),
          can('portfolios.view')
            ? api.portfolios.list().then((all) => all.filter((p: any) => p.fund_id === detailId))
            : Promise.resolve([])
        ]);
        if (!cancelled) {
          setHub({
            fund,
            unitPrice: priceRes?.unit_price || null,
            holders,
            subscriptions: (subscriptions || []).slice(0, 10),
            redemptions: (redemptions || []).slice(0, 10),
            portfolios
          });
          setHubTab('overview');
        }
      } catch (e: any) {
        if (!cancelled) {
          setHub(null);
          await alertError('Fund hub', e.message);
        }
      } finally {
        if (!cancelled) setHubLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [detailId, can]);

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

  const startEdit = (row: any) => {
    setDetail(null);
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
    setFormOpen(true);
  };

  const openHub = (id: string) => {
    setRouteInLocation(`${ROUTES.FUNDS}/${id}`);
  };

  const closeHub = () => {
    setRouteInLocation(ROUTES.FUNDS);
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

    const savedId = editingId;
    try {
      if (editingId) {
        await api.funds.update(editingId, payload);
        await alertSuccess('Fund updated');
      } else {
        await api.funds.create(payload);
        await alertSuccess('Fund created');
      }
      setFormOpen(false);
      resetForm();
      await load();
      if (detailId && savedId === detailId) {
        try {
          const fund = await api.funds.get(detailId);
          setHub((h) => (h ? { ...h, fund } : h));
        } catch {
          /* hub refresh optional */
        }
      }
    } catch (err: any) {
      await alertError(editingId ? 'Update failed' : 'Create failed', err.message);
    }
  };

  const canWrite = can('funds.create') || can('funds.edit');
  const canEdit = can('funds.edit');

  const renderFundFormModal = () =>
    formOpen ? (
      <div
        className="modal-backdrop modal-backdrop--trade"
        role="presentation"
        onClick={closeForm}
      >
        <div
          className="modal modal--compose"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fund-form-title"
          onClick={(e) => e.stopPropagation()}
        >
          <form className="trade-form trade-form--modal" onSubmit={save}>
            <div className="trade-form__header">
              <div>
                <h2 id="fund-form-title" className="trade-form__title">
                  {editingId ? 'Edit fund' : 'New fund'}
                </h2>
                <p className="trade-form__subtitle">Open-ended unit trust master data.</p>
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
                        placeholder="Auto FND-000001"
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
                    <span>Strategy</span>
                    <input
                      value={form.strategy}
                      onChange={(e) => setForm((f) => ({ ...f, strategy: e.target.value }))}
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
                </div>
              </section>

              <section className="trade-form__section">
                <h3 className="trade-form__section-title">
                  Settings
                  <span className="trade-form__currency">
                    {String(form.base_currency || 'NGN').toUpperCase()}
                  </span>
                </h3>
                <div className="trade-form__grid trade-form__grid--2">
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
                      onChange={(e) =>
                        setForm((f) => ({ ...f, inception_date: e.target.value }))
                      }
                    />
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
                {editingId ? 'Save changes' : 'Create fund'}
              </button>
            </div>
          </form>
        </div>
      </div>
    ) : null;

  const renderFundDetailModal = () =>
    detail && !detailId ? (
      <div
        className="modal-backdrop modal-backdrop--trade"
        role="presentation"
        onClick={() => setDetail(null)}
      >
        <div
          className="modal modal--trade"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fund-detail-title"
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

            <h2 id="fund-detail-title" className="trade-modal__asset">
              {detail.name || 'Fund'}
            </h2>
            <p className="trade-modal__story">
              {detail.strategy || 'No strategy'}
              {' · '}
              {detail.base_currency}
              {detail.inception_date ? ` · ${fmtDate(detail.inception_date)}` : ''}
            </p>

            <div className="trade-modal__amount">
              <span className="trade-modal__amount-label">Outstanding units</span>
              <div className="trade-modal__amount-value">
                {fmt(detail.outstanding_units, 4)}
              </div>
            </div>
          </div>

          <div className="trade-modal__body">
            <dl className="trade-modal__rows">
              <div>
                <dt>Strategy</dt>
                <dd>{detail.strategy || '—'}</dd>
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
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setDetail(null);
                openHub(detail.id);
              }}
            >
              Open fund hub
            </button>
            {canEdit ? (
              <button type="button" className="btn btn-primary" onClick={() => startEdit(detail)}>
                Edit
              </button>
            ) : null}
          </div>
        </div>
      </div>
    ) : null;

  if (detailId) {
    if (hubLoading && !hub) {
      return (
        <>
          <p style={{ color: 'var(--ink-muted)' }}>Loading fund hub…</p>
          {renderFundFormModal()}
        </>
      );
    }
    if (!hub) {
      return (
        <>
          <div className="card-surface" style={{ padding: '1.25rem' }}>
            <button type="button" className="btn btn-ghost" onClick={closeHub}>
              ← Back to funds
            </button>
            <p style={{ color: 'var(--ink-muted)' }}>Fund not found.</p>
          </div>
          {renderFundFormModal()}
        </>
      );
    }
    const { fund, unitPrice, holders, subscriptions, redemptions, portfolios } = hub;
    const tabs: { id: typeof hubTab; label: string }[] = [
      { id: 'overview', label: 'Overview' },
      { id: 'holders', label: 'Unit holders' },
      { id: 'dealing', label: 'Subscriptions / Redemptions' },
      { id: 'portfolios', label: 'Portfolios' }
    ];

    return (
      <div style={{ display: 'grid', gap: '1.25rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-start' }}>
          <button type="button" className="btn btn-ghost" onClick={closeHub}>
            ← Funds
          </button>
          <div style={{ flex: 1, minWidth: 200 }}>
            <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
              {fund.code} — {fund.name}
            </h1>
            <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
              Fund hub · <StatusBadge value={fund.status} />
            </p>
          </div>
          {canWrite ? (
            <button type="button" className="btn btn-ghost" onClick={() => startEdit(fund)}>
              Edit master
            </button>
          ) : null}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`btn ${hubTab === t.id ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setHubTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {hubTab === 'overview' ? (
          <div
            style={{
              display: 'grid',
              gap: '1rem',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))'
            }}
          >
            <div className="card-surface" style={{ padding: '1.1rem' }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', textTransform: 'uppercase' }}>
                Outstanding units
              </div>
              <div style={{ fontSize: '1.5rem', fontWeight: 600, marginTop: 6 }}>
                {fmt(fund.outstanding_units, 4)}
              </div>
            </div>
            <div className="card-surface" style={{ padding: '1.1rem' }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', textTransform: 'uppercase' }}>
                Latest published unit price
              </div>
              <div style={{ fontSize: '1.5rem', fontWeight: 600, marginTop: 6 }}>
                {unitPrice ? fmt(unitPrice.price, 6) : '—'}
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', marginTop: 4 }}>
                {unitPrice?.as_of_date
                  ? `As of ${String(unitPrice.as_of_date).slice(0, 10)}`
                  : 'No published NAV yet'}
              </div>
            </div>
            <div className="card-surface" style={{ padding: '1.1rem' }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', textTransform: 'uppercase' }}>
                Currency / strategy
              </div>
              <div style={{ marginTop: 6, fontWeight: 600 }}>{fund.base_currency || 'NGN'}</div>
              <div style={{ fontSize: '0.85rem', color: 'var(--ink-muted)', marginTop: 4 }}>
                {fund.strategy || '—'}
              </div>
            </div>
            <div className="card-surface" style={{ padding: '1.1rem', display: 'grid', gap: 8 }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', textTransform: 'uppercase' }}>
                Valuation & NAV
              </div>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ justifyContent: 'flex-start' }}
                onClick={() => setRouteInLocation(ROUTES.VALUATIONS)}
              >
                Run valuation →
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ justifyContent: 'flex-start' }}
                onClick={() => setRouteInLocation(ROUTES.NAV)}
              >
                NAV management →
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ justifyContent: 'flex-start' }}
                onClick={() => setRouteInLocation(ROUTES.UNIT_PRICING)}
              >
                Unit prices →
              </button>
            </div>
          </div>
        ) : null}

        {hubTab === 'holders' ? (
          <div className="card-surface" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Account</th>
                    <th>Investor</th>
                    <th className="num">Units</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {holders.map((uh) => (
                    <tr key={uh.id}>
                      <td>{uh.account_number}</td>
                      <td>
                        {uh.investor?.code || uh.investor_id} — {uh.investor?.full_name || ''}
                      </td>
                      <td className="num">{fmt(uh.unit_balance, 4)}</td>
                      <td>
                        <StatusBadge value={uh.status} />
                      </td>
                    </tr>
                  ))}
                  {!holders.length ? (
                    <tr>
                      <td colSpan={4} style={{ color: 'var(--ink-muted)' }}>
                        No unit holders for this fund.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {hubTab === 'dealing' ? (
          <div style={{ display: 'grid', gap: '1rem' }}>
            <div className="card-surface" style={{ padding: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Recent subscriptions</h2>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setRouteInLocation(ROUTES.SUBSCRIPTIONS)}
                >
                  Open subscriptions →
                </button>
              </div>
              <div className="table-wrap" style={{ marginTop: 8 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Investor</th>
                      <th className="num">Amount</th>
                      <th className="num">Units</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subscriptions.map((s) => (
                      <tr key={s.id}>
                        <td>{s.code}</td>
                        <td>{s.unit_holder?.investor?.full_name || '—'}</td>
                        <td className="num">{fmt(s.amount)}</td>
                        <td className="num">{fmt(s.units, 4)}</td>
                        <td>
                          <StatusBadge value={s.status} />
                        </td>
                      </tr>
                    ))}
                    {!subscriptions.length ? (
                      <tr>
                        <td colSpan={5} style={{ color: 'var(--ink-muted)' }}>
                          No subscriptions yet.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="card-surface" style={{ padding: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Recent redemptions</h2>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setRouteInLocation(ROUTES.REDEMPTIONS)}
                >
                  Open redemptions →
                </button>
              </div>
              <div className="table-wrap" style={{ marginTop: 8 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Investor</th>
                      <th className="num">Units</th>
                      <th className="num">Net</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {redemptions.map((r) => (
                      <tr key={r.id}>
                        <td>{r.code}</td>
                        <td>{r.unit_holder?.investor?.full_name || '—'}</td>
                        <td className="num">{fmt(r.units, 4)}</td>
                        <td className="num">{fmt(r.net_amount)}</td>
                        <td>
                          <StatusBadge value={r.status} />
                        </td>
                      </tr>
                    ))}
                    {!redemptions.length ? (
                      <tr>
                        <td colSpan={5} style={{ color: 'var(--ink-muted)' }}>
                          No redemptions yet.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : null}

        {hubTab === 'portfolios' ? (
          <div className="card-surface" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Name</th>
                    <th>Currency</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {portfolios.map((p) => (
                    <tr key={p.id}>
                      <td>{p.code}</td>
                      <td>{p.name}</td>
                      <td>{p.base_currency}</td>
                      <td>
                        <StatusBadge value={p.status} />
                      </td>
                    </tr>
                  ))}
                  {!portfolios.length ? (
                    <tr>
                      <td colSpan={4} style={{ color: 'var(--ink-muted)' }}>
                        No portfolios linked to this fund.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {renderFundFormModal()}
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div className="page-header-row">
        <div>
          <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
            Funds
          </h1>
          <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
            Open-ended unit trust funds. Click a row for details or open the fund hub.
          </p>
        </div>
        {canWrite ? (
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            New fund
          </button>
        ) : null}
      </div>

      <div className="card-surface" style={{ padding: '1rem' }}>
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
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Fund</th>
                <th>Strategy</th>
                <th className="num">Units</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ color: 'var(--ink-muted)' }}>
                    No funds yet.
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
                        <span className="cell-stack__primary">{row.strategy || '—'}</span>
                        <span className="cell-stack__secondary">{row.base_currency}</span>
                      </div>
                    </td>
                    <td className="num">
                      <span className="cell-stack__primary">{fmt(row.outstanding_units, 4)}</span>
                    </td>
                    <td>
                      <div className="cell-stack">
                        <StatusBadge value={row.status} />
                        {row.inception_date ? (
                          <span className="cell-stack__secondary">
                            {fmtDate(row.inception_date)}
                          </span>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {renderFundFormModal()}
      {renderFundDetailModal()}
    </div>
  );
};
