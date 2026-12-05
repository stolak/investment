import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import { alertError, alertSuccess } from '../utils/alerts';
import { useAuth } from '../context/AuthContext';

const emptyForm = {
  fund_id: '',
  amount_per_unit: '',
  declaration_date: new Date().toISOString().slice(0, 10),
  record_date: '',
  payment_date: '',
  memo: ''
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
  return v.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export const DividendsPage: React.FC = () => {
  const { can, user } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [funds, setFunds] = useState<any[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    try {
      const [divs, fnd] = await Promise.all([api.dividends.list(), api.funds.list()]);
      setRows(divs);
      setFunds(fnd);
    } catch (e: any) {
      await alertError('Dividends', e.message);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.dividends.create({
        fund_id: form.fund_id,
        amount_per_unit: form.amount_per_unit,
        declaration_date: form.declaration_date,
        record_date: form.record_date || null,
        payment_date: form.payment_date || null,
        memo: form.memo.trim() || undefined
      });
      await alertSuccess('Draft dividend created');
      setForm(emptyForm);
      await load();
    } catch (err: any) {
      await alertError('Create failed', err.message);
    }
  };

  const runAction = async (id: string, action: 'submit' | 'approve' | 'reject') => {
    setBusyId(id);
    try {
      if (action === 'submit') await api.dividends.submit(id);
      if (action === 'approve') await api.dividends.approve(id);
      if (action === 'reject') {
        const reason = window.prompt('Rejection reason');
        if (!reason?.trim()) {
          setBusyId(null);
          return;
        }
        await api.dividends.reject(id, { reason: reason.trim() });
      }
      await alertSuccess(`Dividend ${action}${action.endsWith('e') ? 'd' : 'ed'}`);
      await load();
    } catch (err: any) {
      await alertError(`${action} failed`, err.message);
    } finally {
      setBusyId(null);
    }
  };

  const payEnt = async (divId: string, ent: any) => {
    const remaining = Number(ent.amount) - Number(ent.amount_paid || 0);
    const raw = window.prompt(`Pay amount (remaining ${remaining})`, String(remaining));
    if (!raw) return;
    setBusyId(divId);
    try {
      await api.dividends.payEntitlement(divId, ent.id, { amount: raw });
      await alertSuccess('Dividend payment recorded');
      await load();
    } catch (err: any) {
      await alertError('Pay failed', err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div>
        <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
          Dividends
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Fund dividend declarations — approve snapshots entitlements from unit balances.
        </p>
      </div>

      {can('dividends.create') && (
        <form className="card-surface" style={{ padding: '1.25rem' }} onSubmit={save}>
          <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>Create dividend declaration</h2>
          <div className="form-grid">
            <label className="field">
              <span>Fund</span>
              <select
                value={form.fund_id}
                onChange={(e) => setForm((f) => ({ ...f, fund_id: e.target.value }))}
                required
              >
                <option value="">Select…</option>
                {funds.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.code} — {f.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Amount per unit</span>
              <input
                value={form.amount_per_unit}
                onChange={(e) => setForm((f) => ({ ...f, amount_per_unit: e.target.value }))}
                required
              />
            </label>
            <label className="field">
              <span>Declaration date</span>
              <input
                type="date"
                value={form.declaration_date}
                onChange={(e) => setForm((f) => ({ ...f, declaration_date: e.target.value }))}
                required
              />
            </label>
            <label className="field">
              <span>Record date</span>
              <input
                type="date"
                value={form.record_date}
                onChange={(e) => setForm((f) => ({ ...f, record_date: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Payment date</span>
              <input
                type="date"
                value={form.payment_date}
                onChange={(e) => setForm((f) => ({ ...f, payment_date: e.target.value }))}
              />
            </label>
            <label className="field" style={{ gridColumn: '1 / -1' }}>
              <span>Memo</span>
              <textarea
                value={form.memo}
                onChange={(e) => setForm((f) => ({ ...f, memo: e.target.value }))}
                rows={2}
              />
            </label>
          </div>
          <div style={{ marginTop: '1rem' }}>
            <button type="submit" className="btn btn-primary">
              Create draft
            </button>
          </div>
        </form>
      )}

      <div className="card-surface" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Fund</th>
                <th className="num">Per unit</th>
                <th>Status</th>
                <th>Entitlements</th>
                <th>Actions</th>
              </tr>
            </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ color: 'var(--ink-muted)' }}>
                  No dividends yet.
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const selfCreated = row.created_by_id && user?.id === row.created_by_id;
                const busy = busyId === row.id;
                return (
                  <tr key={row.id}>
                    <td>{row.code}</td>
                    <td>{row.fund?.code || '—'}</td>
                    <td className="num">{fmt(row.amount_per_unit, 6)}</td>
                    <td>
                      <StatusBadge value={row.status} />
                    </td>
                    <td>
                      {(row.entitlements || []).map((e: any) => (
                        <div key={e.id} style={{ marginBottom: 4 }}>
                          {e.unit_holder?.investor?.code || e.unit_holder?.account_number}:{' '}
                          {fmt(e.amount_paid)} / {fmt(e.amount)} ({e.status})
                          {['approved', 'processing', 'partially_paid', 'posted'].includes(
                            row.status
                          ) &&
                          e.status !== 'paid' &&
                          can('dividends.edit') ? (
                            <button
                              type="button"
                              className="btn btn-ghost"
                              style={{ marginLeft: 6 }}
                              disabled={busy}
                              onClick={() => void payEnt(row.id, e)}
                            >
                              Pay
                            </button>
                          ) : null}
                        </div>
                      ))}
                      {!row.entitlements?.length ? (
                        <span style={{ color: 'var(--ink-muted)' }}>—</span>
                      ) : null}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {row.status === 'draft' && can('dividends.edit') ? (
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={busy}
                            onClick={() => void runAction(row.id, 'submit')}
                          >
                            Submit
                          </button>
                        ) : null}
                        {row.status === 'pending_approval' &&
                        can('dividends.approve') &&
                        !selfCreated ? (
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={busy}
                            onClick={() => void runAction(row.id, 'approve')}
                          >
                            Approve
                          </button>
                        ) : null}
                        {row.status === 'pending_approval' && can('dividends.reject') ? (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            disabled={busy}
                            onClick={() => void runAction(row.id, 'reject')}
                          >
                            Reject
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
