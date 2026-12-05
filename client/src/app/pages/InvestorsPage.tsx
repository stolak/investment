import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import { alertError, alertSuccess } from '../utils/alerts';
import { useAuth } from '../context/AuthContext';
import { ROUTES, setRouteInLocation } from '../routes';

const emptyForm = {
  code: '',
  type: 'individual',
  full_name: '',
  legal_name: '',
  email: '',
  phone: '',
  address_line1: '',
  city: '',
  state: '',
  country: 'NG',
  tax_id: '',
  id_type: '',
  id_number: '',
  kyc_status: 'pending',
  bank_name: '',
  bank_account_name: '',
  bank_account_number: '',
  bank_sort_code: '',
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

export const InvestorsPage: React.FC<Props> = ({ detailId }) => {
  const { can } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [funds, setFunds] = useState<any[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [unitHolders, setUnitHolders] = useState<any[]>([]);
  const [uhForm, setUhForm] = useState({ fund_id: '', notes: '' });
  const [q, setQ] = useState('');
  const [hub, setHub] = useState<{
    investor: any;
    subscriptions: any[];
    redemptions: any[];
    ledger: any[];
  } | null>(null);
  const [hubLoading, setHubLoading] = useState(false);
  const [hubTab, setHubTab] = useState<'overview' | 'accounts' | 'dealing' | 'ledger'>('overview');

  const load = async () => {
    try {
      const [investors, fundRows] = await Promise.all([
        api.investors.list(q ? { q } : undefined),
        can('funds.view') ? api.funds.list() : Promise.resolve([])
      ]);
      setRows(investors);
      setFunds(fundRows);
    } catch (e: any) {
      await alertError('Investors', e.message);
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
        const investor = await api.investors.get(detailId);
        const holderIds = new Set((investor.unit_holders || []).map((uh: any) => uh.id));
        const [subs, reds, statement] = await Promise.all([
          can('subscriptions.view')
            ? api.subscriptions.list().then((all) =>
                all.filter((s: any) => holderIds.has(s.unit_holder_id) || holderIds.has(s.unit_holder?.id))
              )
            : Promise.resolve([]),
          can('redemptions.view')
            ? api.redemptions.list().then((all) =>
                all.filter((r: any) => holderIds.has(r.unit_holder_id) || holderIds.has(r.unit_holder?.id))
              )
            : Promise.resolve([]),
          can('reports.view')
            ? api.reports.investorStatement({ investor_id: detailId }).catch(() => null)
            : Promise.resolve(null)
        ]);
        if (!cancelled) {
          const ledger =
            statement?.ledger_entries ||
            statement?.entries ||
            statement?.lines ||
            statement?.transactions ||
            [];
          setHub({
            investor,
            subscriptions: (subs || []).slice(0, 10),
            redemptions: (reds || []).slice(0, 10),
            ledger: Array.isArray(ledger) ? ledger.slice(0, 15) : []
          });
          setHubTab('overview');
          setUnitHolders(investor.unit_holders || []);
        }
      } catch (e: any) {
        if (!cancelled) {
          setHub(null);
          await alertError('Investor hub', e.message);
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
    setUnitHolders([]);
    setUhForm({ fund_id: '', notes: '' });
  };

  const startEdit = async (row: any) => {
    setEditingId(row.id);
    setForm({
      code: row.code || '',
      type: row.type || 'individual',
      full_name: row.full_name || '',
      legal_name: row.legal_name || '',
      email: row.email || '',
      phone: row.phone || '',
      address_line1: row.address_line1 || '',
      city: row.city || '',
      state: row.state || '',
      country: row.country || 'NG',
      tax_id: row.tax_id || '',
      id_type: row.id_type || '',
      id_number: row.id_number || '',
      kyc_status: row.kyc_status || 'pending',
      bank_name: row.bank_name || '',
      bank_account_name: row.bank_account_name || '',
      bank_account_number: row.bank_account_number || '',
      bank_sort_code: row.bank_sort_code || '',
      status: row.status || 'active',
      notes: row.notes || ''
    });
    try {
      const detail = await api.investors.get(row.id);
      setUnitHolders(detail.unit_holders || []);
    } catch {
      setUnitHolders(row.unit_holders || []);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openHub = (id: string) => {
    setRouteInLocation(`${ROUTES.INVESTORS}/${id}`);
  };

  const closeHub = () => {
    setRouteInLocation(ROUTES.INVESTORS);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: Record<string, unknown> = {
      type: form.type,
      full_name: form.full_name.trim(),
      legal_name: form.legal_name.trim() || undefined,
      email: form.email.trim() || undefined,
      phone: form.phone.trim() || undefined,
      address_line1: form.address_line1.trim() || undefined,
      city: form.city.trim() || undefined,
      state: form.state.trim() || undefined,
      country: form.country.trim() || 'NG',
      tax_id: form.tax_id.trim() || undefined,
      id_type: form.id_type.trim() || undefined,
      id_number: form.id_number.trim() || undefined,
      kyc_status: form.kyc_status,
      bank_name: form.bank_name.trim() || undefined,
      bank_account_name: form.bank_account_name.trim() || undefined,
      bank_account_number: form.bank_account_number.trim() || undefined,
      bank_sort_code: form.bank_sort_code.trim() || undefined,
      status: form.status,
      notes: form.notes.trim() || undefined
    };
    if (!editingId && form.code.trim()) payload.code = form.code.trim();

    try {
      if (editingId) {
        await api.investors.update(editingId, payload);
        await alertSuccess('Investor updated');
      } else {
        await api.investors.create(payload);
        await alertSuccess('Investor created');
      }
      resetForm();
      await load();
    } catch (err: any) {
      await alertError(editingId ? 'Update failed' : 'Create failed', err.message);
    }
  };

  const createUnitHolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const investorId = detailId || editingId;
    if (!investorId) return;
    try {
      await api.unitHolders.create(investorId, {
        fund_id: uhForm.fund_id,
        notes: uhForm.notes.trim() || undefined
      });
      await alertSuccess('Unit holder account opened');
      setUhForm({ fund_id: '', notes: '' });
      const detail = await api.investors.get(investorId);
      setUnitHolders(detail.unit_holders || []);
      if (hub && hub.investor.id === investorId) {
        setHub({ ...hub, investor: detail });
      }
      await load();
    } catch (err: any) {
      await alertError('Unit holder failed', err.message);
    }
  };

  if (detailId) {
    if (hubLoading && !hub) {
      return <p style={{ color: 'var(--ink-muted)' }}>Loading investor hub…</p>;
    }
    if (!hub) {
      return (
        <div className="card-surface" style={{ padding: '1.25rem' }}>
          <button type="button" className="btn btn-ghost" onClick={closeHub}>
            ← Back to investors
          </button>
          <p style={{ color: 'var(--ink-muted)' }}>Investor not found.</p>
        </div>
      );
    }
    const { investor, subscriptions, redemptions, ledger } = hub;
    const holders = investor.unit_holders || unitHolders;
    const tabs: { id: typeof hubTab; label: string }[] = [
      { id: 'overview', label: 'Overview / KYC' },
      { id: 'accounts', label: 'Unit accounts' },
      { id: 'dealing', label: 'Subscriptions / Redemptions' },
      { id: 'ledger', label: 'Ledger' }
    ];

    return (
      <div style={{ display: 'grid', gap: '1.25rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-start' }}>
          <button type="button" className="btn btn-ghost" onClick={closeHub}>
            ← Investors
          </button>
          <div style={{ flex: 1, minWidth: 200 }}>
            <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
              {investor.code} — {investor.full_name}
            </h1>
            <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
              Investor hub · KYC <StatusBadge value={investor.kyc_status} /> ·{' '}
              <StatusBadge value={investor.status} />
            </p>
          </div>
          {can('investors.edit') ? (
            <button type="button" className="btn btn-ghost" onClick={() => void startEdit(investor)}>
              Edit master
            </button>
          ) : null}
          {can('reports.view') ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setRouteInLocation(ROUTES.REPORTS)}
            >
              Statement report →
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
            className="card-surface"
            style={{
              padding: '1.25rem',
              display: 'grid',
              gap: '0.75rem',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))'
            }}
          >
            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', textTransform: 'uppercase' }}>
                Type
              </div>
              <div style={{ textTransform: 'capitalize' }}>{investor.type}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', textTransform: 'uppercase' }}>
                Email
              </div>
              <div>{investor.email || '—'}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', textTransform: 'uppercase' }}>
                Phone
              </div>
              <div>{investor.phone || '—'}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', textTransform: 'uppercase' }}>
                Tax ID
              </div>
              <div>{investor.tax_id || '—'}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', textTransform: 'uppercase' }}>
                ID
              </div>
              <div>
                {investor.id_type || '—'} {investor.id_number || ''}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', textTransform: 'uppercase' }}>
                Bank
              </div>
              <div>
                {investor.bank_name || '—'}
                {investor.bank_account_number ? ` · ${investor.bank_account_number}` : ''}
              </div>
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', textTransform: 'uppercase' }}>
                Address
              </div>
              <div>
                {[investor.address_line1, investor.city, investor.state, investor.country]
                  .filter(Boolean)
                  .join(', ') || '—'}
              </div>
            </div>
          </div>
        ) : null}

        {hubTab === 'accounts' ? (
          <div className="card-surface" style={{ padding: '1.25rem' }}>
            {can('investors.create') ? (
              <form
                onSubmit={createUnitHolder}
                style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: '1rem' }}
              >
                <select
                  value={uhForm.fund_id}
                  onChange={(e) => setUhForm((f) => ({ ...f, fund_id: e.target.value }))}
                  required
                  style={{ minWidth: 220 }}
                >
                  <option value="">Select fund…</option>
                  {funds
                    .filter((f) => f.status === 'active' || f.status === 'draft')
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.code} — {f.name}
                      </option>
                    ))}
                </select>
                <input
                  placeholder="Notes (optional)"
                  value={uhForm.notes}
                  onChange={(e) => setUhForm((f) => ({ ...f, notes: e.target.value }))}
                />
                <button type="submit" className="btn btn-primary">
                  Open account
                </button>
              </form>
            ) : null}
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Account</th>
                    <th>Fund</th>
                    <th className="num">Units</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {holders.map((uh: any) => (
                    <tr key={uh.id}>
                      <td>{uh.account_number}</td>
                      <td>
                        <div className="cell-stack">
                          <span className="cell-stack__primary">{uh.fund?.code || uh.fund_id}</span>
                          {uh.fund?.name ? <span className="muted">{uh.fund.name}</span> : null}
                        </div>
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
                        No unit holder accounts yet.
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
                  Subscriptions →
                </button>
              </div>
              <div className="table-wrap" style={{ marginTop: 8 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Fund</th>
                      <th className="num">Amount</th>
                      <th className="num">Units</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subscriptions.map((s) => (
                      <tr key={s.id}>
                        <td>{s.code}</td>
                        <td>{s.unit_holder?.fund?.code || '—'}</td>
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
                  Redemptions →
                </button>
              </div>
              <div className="table-wrap" style={{ marginTop: 8 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Fund</th>
                      <th className="num">Units</th>
                      <th className="num">Net</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {redemptions.map((r) => (
                      <tr key={r.id}>
                        <td>{r.code}</td>
                        <td>{r.unit_holder?.fund?.code || '—'}</td>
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

        {hubTab === 'ledger' ? (
          <div className="card-surface" style={{ padding: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Ledger snippet</h2>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setRouteInLocation(ROUTES.REPORTS)}
              >
                Full statement →
              </button>
            </div>
            <div className="table-wrap" style={{ marginTop: 8 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Type</th>
                    <th>Memo</th>
                    <th className="num">Units Δ</th>
                    <th className="num">Amount Δ</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.map((line: any, i: number) => (
                    <tr key={line.id || i}>
                      <td>
                        {String(line.entry_date || line.as_of_date || line.created_at || '').slice(0, 10) ||
                          '—'}
                      </td>
                      <td>{line.source_type || line.type || '—'}</td>
                      <td>{line.memo || line.notes || line.summary || '—'}</td>
                      <td className="num">{fmt(line.units_delta ?? line.units, 4)}</td>
                      <td className="num">{fmt(line.amount_delta ?? line.amount)}</td>
                    </tr>
                  ))}
                  {!ledger.length ? (
                    <tr>
                      <td colSpan={5} style={{ color: 'var(--ink-muted)' }}>
                        No ledger entries yet. Post a subscription or redemption to populate.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {editingId === investor.id ? (
          <form className="card-surface" style={{ padding: '1.25rem' }} onSubmit={save}>
            <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>Edit investor</h2>
            <div className="form-grid">
              <label className="field">
                <span>Full name</span>
                <input
                  value={form.full_name}
                  onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
                  required
                />
              </label>
              <label className="field">
                <span>KYC status</span>
                <select
                  value={form.kyc_status}
                  onChange={(e) => setForm((f) => ({ ...f, kyc_status: e.target.value }))}
                >
                  <option value="pending">Pending</option>
                  <option value="in_review">In review</option>
                  <option value="verified">Verified</option>
                  <option value="rejected">Rejected</option>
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
                  <option value="suspended">Suspended</option>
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
          Investors
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Investor masters and unit accounts — click a row for the investor hub.
        </p>
      </div>

      {(can('investors.create') || can('investors.edit')) && (
        <form className="card-surface" style={{ padding: '1.25rem' }} onSubmit={save}>
          <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>
            {editingId ? 'Edit investor' : 'Create investor'}
          </h2>
          <div className="form-grid">
            {!editingId && (
              <label className="field">
                <span>Code (optional)</span>
                <input
                  value={form.code}
                  onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                  placeholder="Auto INV-000001"
                />
              </label>
            )}
            <label className="field">
              <span>Type</span>
              <select
                value={form.type}
                onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
              >
                <option value="individual">Individual</option>
                <option value="corporate">Corporate</option>
              </select>
            </label>
            <label className="field">
              <span>Full name</span>
              <input
                value={form.full_name}
                onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
                required
              />
            </label>
            <label className="field">
              <span>Email</span>
              <input
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>KYC status</span>
              <select
                value={form.kyc_status}
                onChange={(e) => setForm((f) => ({ ...f, kyc_status: e.target.value }))}
              >
                <option value="pending">Pending</option>
                <option value="in_review">In review</option>
                <option value="verified">Verified</option>
                <option value="rejected">Rejected</option>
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
                <option value="suspended">Suspended</option>
              </select>
            </label>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: '1rem' }}>
            <button type="submit" className="btn btn-primary">
              {editingId ? 'Save changes' : 'Create investor'}
            </button>
            {editingId ? (
              <button type="button" className="btn btn-ghost" onClick={resetForm}>
                Cancel
              </button>
            ) : null}
          </div>
        </form>
      )}

      {editingId && can('investors.view') ? (
        <div className="card-surface" style={{ padding: '1.25rem' }}>
          <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>Unit holder accounts</h2>
          {can('investors.create') ? (
            <form
              onSubmit={createUnitHolder}
              style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: '1rem' }}
            >
              <select
                value={uhForm.fund_id}
                onChange={(e) => setUhForm((f) => ({ ...f, fund_id: e.target.value }))}
                required
                style={{ minWidth: 220 }}
              >
                <option value="">Select fund…</option>
                {funds
                  .filter((f) => f.status === 'active' || f.status === 'draft')
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.code} — {f.name}
                    </option>
                  ))}
              </select>
              <button type="submit" className="btn btn-primary">
                Open account
              </button>
            </form>
          ) : null}
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Fund</th>
                  <th className="num">Units</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {unitHolders.map((uh) => (
                  <tr key={uh.id}>
                    <td>{uh.account_number}</td>
                    <td>{uh.fund?.code || uh.fund_id}</td>
                    <td className="num">{uh.unit_balance ?? 0}</td>
                    <td>
                      <StatusBadge value={uh.status} />
                    </td>
                  </tr>
                ))}
                {!unitHolders.length ? (
                  <tr>
                    <td colSpan={4} style={{ color: 'var(--ink-muted)' }}>
                      No unit holder accounts yet.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <div className="card-surface" style={{ padding: '1rem' }}>
        <div style={{ display: 'flex', gap: 8, marginBottom: '0.75rem' }}>
          <input
            placeholder="Search investors…"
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
                <th>Type</th>
                <th>KYC</th>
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
                  <td>{row.full_name}</td>
                  <td style={{ textTransform: 'capitalize' }}>{row.type}</td>
                  <td>
                    <StatusBadge value={row.kyc_status} />
                  </td>
                  <td>
                    <StatusBadge value={row.status} />
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <button type="button" className="btn btn-ghost" onClick={() => openHub(row.id)}>
                      Open
                    </button>
                    {can('investors.edit') ? (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => void startEdit(row)}
                      >
                        Edit
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
              {!rows.length ? (
                <tr>
                  <td colSpan={6} style={{ color: 'var(--ink-muted)' }}>
                    No investors yet.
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
