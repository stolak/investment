import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import { alertError, alertSuccess } from '../utils/alerts';
import { useAuth } from '../context/AuthContext';

const emptyForm = {
  investor_id: '',
  fund_id: '',
  amount: '',
  unit_price: '',
  fees: '0',
  dealing_date: new Date().toISOString().slice(0, 10),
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

export const SubscriptionsPage: React.FC = () => {
  const { can, user } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [investors, setInvestors] = useState<any[]>([]);
  const [funds, setFunds] = useState<any[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    try {
      const [subs, inv, fnd] = await Promise.all([
        api.subscriptions.list(),
        api.investors.list(),
        api.funds.list()
      ]);
      setRows(subs);
      setInvestors(inv);
      setFunds(fnd);
    } catch (e: any) {
      await alertError('Subscriptions', e.message);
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
      investor_id: row.unit_holder?.investor_id || '',
      fund_id: row.unit_holder?.fund_id || '',
      amount: String(row.amount ?? ''),
      unit_price: String(row.unit_price ?? ''),
      fees: String(row.fees ?? '0'),
      dealing_date: row.dealing_date ? String(row.dealing_date).slice(0, 10) : '',
      memo: row.memo || ''
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: Record<string, unknown> = {
      investor_id: form.investor_id,
      fund_id: form.fund_id,
      amount: form.amount,
      unit_price: form.unit_price,
      fees: form.fees || 0,
      dealing_date: form.dealing_date,
      memo: form.memo.trim() || undefined
    };
    try {
      if (editingId) {
        await api.subscriptions.update(editingId, payload);
        await alertSuccess('Subscription updated');
      } else {
        await api.subscriptions.create(payload);
        await alertSuccess('Draft subscription created');
      }
      resetForm();
      await load();
    } catch (err: any) {
      await alertError(editingId ? 'Update failed' : 'Create failed', err.message);
    }
  };

  const runAction = async (id: string, action: 'submit' | 'approve' | 'reject' | 'post') => {
    setBusyId(id);
    try {
      if (action === 'submit') await api.subscriptions.submit(id);
      if (action === 'approve') await api.subscriptions.approve(id);
      if (action === 'post') await api.subscriptions.post(id);
      if (action === 'reject') {
        const reason = window.prompt('Rejection reason');
        if (!reason?.trim()) {
          setBusyId(null);
          return;
        }
        await api.subscriptions.reject(id, { reason: reason.trim() });
      }
      await alertSuccess(`Subscription ${action}${action.endsWith('e') ? 'd' : 'ed'}`);
      await load();
    } catch (err: any) {
      await alertError(`${action} failed`, err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div>
        <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
          Subscriptions
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Investor unit subscriptions with maker-checker and journal posting.
        </p>
      </div>

      {(can('subscriptions.create') || can('subscriptions.edit')) && (
        <form className="card-surface" style={{ padding: '1.25rem' }} onSubmit={save}>
          <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>
            {editingId ? 'Edit draft' : 'Create subscription'}
          </h2>
          <div className="form-grid">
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
              <span>Amount</span>
              <input
                value={form.amount}
                onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                required
              />
            </label>
            <label className="field">
              <span>Unit price</span>
              <input
                value={form.unit_price}
                onChange={(e) => setForm((f) => ({ ...f, unit_price: e.target.value }))}
                required
              />
            </label>
            <label className="field">
              <span>Fees</span>
              <input
                value={form.fees}
                onChange={(e) => setForm((f) => ({ ...f, fees: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Dealing date</span>
              <input
                type="date"
                value={form.dealing_date}
                onChange={(e) => setForm((f) => ({ ...f, dealing_date: e.target.value }))}
                required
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
          <div style={{ display: 'flex', gap: 8, marginTop: '1rem' }}>
            <button type="submit" className="btn btn-primary">
              {editingId ? 'Save draft' : 'Create draft'}
            </button>
            {editingId ? (
              <button type="button" className="btn btn-ghost" onClick={resetForm}>
                Cancel
              </button>
            ) : null}
          </div>
        </form>
      )}

      <div className="card-surface" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Investor</th>
                <th>Fund</th>
                <th className="num">Amount</th>
                <th className="num">Price</th>
                <th className="num">Units</th>
                <th className="num">Net</th>
                <th>Status</th>
                <th>Journal</th>
                <th>Actions</th>
              </tr>
            </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={10} style={{ color: 'var(--ink-muted)' }}>
                  No subscriptions yet.
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const selfCreated = row.created_by_id && user?.id === row.created_by_id;
                const busy = busyId === row.id;
                return (
                  <tr key={row.id}>
                    <td>{row.code}</td>
                    <td>{row.unit_holder?.investor?.code || '—'}</td>
                    <td>{row.unit_holder?.fund?.code || '—'}</td>
                    <td className="num">{fmt(row.amount)}</td>
                    <td className="num">{fmt(row.unit_price, 6)}</td>
                    <td className="num">{fmt(row.units, 6)}</td>
                    <td className="num">{fmt(row.net_amount)}</td>
                    <td>
                      <StatusBadge value={row.status} />
                    </td>
                    <td>{row.journal_entry?.entry_number || '—'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {row.status === 'draft' && can('subscriptions.edit') ? (
                          <>
                            <button
                              type="button"
                              className="btn btn-ghost"
                              disabled={busy}
                              onClick={() => startEdit(row)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-primary"
                              disabled={busy}
                              onClick={() => void runAction(row.id, 'submit')}
                            >
                              Submit
                            </button>
                          </>
                        ) : null}
                        {row.status === 'pending_approval' &&
                        can('subscriptions.approve') &&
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
                        {row.status === 'pending_approval' && can('subscriptions.reject') ? (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            disabled={busy}
                            onClick={() => void runAction(row.id, 'reject')}
                          >
                            Reject
                          </button>
                        ) : null}
                        {row.status === 'approved' && can('subscriptions.post') ? (
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={busy}
                            onClick={() => void runAction(row.id, 'post')}
                          >
                            Post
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
