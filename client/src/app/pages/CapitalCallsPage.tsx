import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import { alertError, alertSuccess } from '../utils/alerts';
import { useAuth } from '../context/AuthContext';

const emptyForm = {
  fund_id: '',
  investor_id: '',
  amount_called: '',
  call_date: new Date().toISOString().slice(0, 10),
  due_date: '',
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

export const CapitalCallsPage: React.FC = () => {
  const { can, user } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [investors, setInvestors] = useState<any[]>([]);
  const [funds, setFunds] = useState<any[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    try {
      const [calls, inv, fnd] = await Promise.all([
        api.capitalCalls.list(),
        api.investors.list(),
        api.funds.list()
      ]);
      setRows(calls);
      setInvestors(inv);
      setFunds(fnd);
    } catch (e: any) {
      await alertError('Capital calls', e.message);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.capitalCalls.create({
        fund_id: form.fund_id,
        call_date: form.call_date,
        due_date: form.due_date || null,
        memo: form.memo.trim() || undefined,
        allocations: [
          {
            investor_id: form.investor_id,
            amount_called: form.amount_called
          }
        ]
      });
      await alertSuccess('Draft capital call created');
      setForm(emptyForm);
      await load();
    } catch (err: any) {
      await alertError('Create failed', err.message);
    }
  };

  const runAction = async (id: string, action: 'submit' | 'approve' | 'reject') => {
    setBusyId(id);
    try {
      if (action === 'submit') await api.capitalCalls.submit(id);
      if (action === 'approve') await api.capitalCalls.approve(id);
      if (action === 'reject') {
        const reason = window.prompt('Rejection reason');
        if (!reason?.trim()) {
          setBusyId(null);
          return;
        }
        await api.capitalCalls.reject(id, { reason: reason.trim() });
      }
      await alertSuccess(`Capital call ${action}${action.endsWith('e') ? 'd' : 'ed'}`);
      await load();
    } catch (err: any) {
      await alertError(`${action} failed`, err.message);
    } finally {
      setBusyId(null);
    }
  };

  const payAlloc = async (callId: string, alloc: any) => {
    const remaining = Number(alloc.amount_called) - Number(alloc.amount_paid || 0);
    const raw = window.prompt(`Pay amount (remaining ${remaining})`, String(remaining));
    if (!raw) return;
    setBusyId(callId);
    try {
      await api.capitalCalls.payAllocation(callId, alloc.id, { amount: raw });
      await alertSuccess('Contribution recorded');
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
          Capital Calls
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Fund capital calls with allocations and contribution payments.
        </p>
      </div>

      {can('capital_calls.create') && (
        <form className="card-surface" style={{ padding: '1.25rem' }} onSubmit={save}>
          <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>Create capital call</h2>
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
              <span>Investor</span>
              <select
                value={form.investor_id}
                onChange={(e) => setForm((f) => ({ ...f, investor_id: e.target.value }))}
                required
              >
                <option value="">Select…</option>
                {investors.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.code} — {i.full_name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Amount called</span>
              <input
                value={form.amount_called}
                onChange={(e) => setForm((f) => ({ ...f, amount_called: e.target.value }))}
                required
              />
            </label>
            <label className="field">
              <span>Call date</span>
              <input
                type="date"
                value={form.call_date}
                onChange={(e) => setForm((f) => ({ ...f, call_date: e.target.value }))}
                required
              />
            </label>
            <label className="field">
              <span>Due date</span>
              <input
                type="date"
                value={form.due_date}
                onChange={(e) => setForm((f) => ({ ...f, due_date: e.target.value }))}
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
                <th className="num">Total</th>
                <th>Status</th>
                <th>Allocations</th>
                <th>Actions</th>
              </tr>
            </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ color: 'var(--ink-muted)' }}>
                  No capital calls yet.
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
                    <td className="num">{fmt(row.total_amount)}</td>
                    <td>
                      <StatusBadge value={row.status} />
                    </td>
                    <td>
                      {(row.allocations || []).map((a: any) => (
                        <div key={a.id} style={{ marginBottom: 4 }}>
                          {a.unit_holder?.investor?.code || a.unit_holder?.account_number}:{' '}
                          {fmt(a.amount_paid)} / {fmt(a.amount_called)} ({a.status})
                          {['approved', 'processing', 'partially_paid'].includes(row.status) &&
                          a.status !== 'paid' &&
                          (can('contributions.create') || can('capital_calls.edit')) ? (
                            <button
                              type="button"
                              className="btn btn-ghost"
                              style={{ marginLeft: 6 }}
                              disabled={busy}
                              onClick={() => void payAlloc(row.id, a)}
                            >
                              Pay
                            </button>
                          ) : null}
                        </div>
                      ))}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {row.status === 'draft' && can('capital_calls.edit') ? (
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
                        can('capital_calls.approve') &&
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
                        {row.status === 'pending_approval' && can('capital_calls.reject') ? (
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
