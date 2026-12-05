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

  if (detailId) {
    if (hubLoading && !hub) {
      return <p style={{ color: 'var(--ink-muted)' }}>Loading fund hub…</p>;
    }
    if (!hub) {
      return (
        <div className="card-surface" style={{ padding: '1.25rem' }}>
          <button type="button" className="btn btn-ghost" onClick={closeHub}>
            ← Back to funds
          </button>
          <p style={{ color: 'var(--ink-muted)' }}>Fund not found.</p>
        </div>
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
          {can('funds.edit') ? (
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

        {editingId === fund.id && (can('funds.create') || can('funds.edit')) ? (
          <form className="card-surface" style={{ padding: '1.25rem' }} onSubmit={save}>
            <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>Edit fund</h2>
            <div className="form-grid">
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
            <div style={{ display: 'flex', gap: 8, marginTop: '1rem' }}>
              <button type="submit" className="btn btn-primary">
                Save changes
              </button>
              <button type="button" className="btn btn-ghost" onClick={resetForm}>
                Cancel
              </button>
            </div>
          </form>
        ) : null}
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div>
        <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
          Funds
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Open-ended unit trust funds — click a row for the fund hub.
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
                <tr
                  key={row.id}
                  style={{ cursor: 'pointer' }}
                  onClick={() => openHub(row.id)}
                >
                  <td>{row.code}</td>
                  <td>{row.name}</td>
                  <td>{row.strategy || '—'}</td>
                  <td>{row.base_currency}</td>
                  <td>
                    <StatusBadge value={row.status} />
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <button type="button" className="btn btn-ghost" onClick={() => openHub(row.id)}>
                      Open
                    </button>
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
    </div>
  );
};
