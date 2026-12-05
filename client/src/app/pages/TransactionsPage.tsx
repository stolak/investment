import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import { alertError, alertSuccess } from '../utils/alerts';
import { useAuth } from '../context/AuthContext';

const emptyForm = {
  portfolio_id: '',
  asset_id: '',
  txn_type: 'buy',
  quantity: '',
  price: '',
  fees: '0',
  trade_date: new Date().toISOString().slice(0, 10),
  settlement_date: '',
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
  return v.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
}

export const TransactionsPage: React.FC = () => {
  const { can, user } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [portfolios, setPortfolios] = useState<any[]>([]);
  const [assets, setAssets] = useState<any[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    try {
      const [txns, portfolioRows, assetRows] = await Promise.all([
        api.transactions.list(),
        api.portfolios.list(),
        api.assets.list()
      ]);
      setRows(txns);
      setPortfolios(portfolioRows);
      setAssets(assetRows);
    } catch (e: any) {
      await alertError('Transactions', e.message);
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
      portfolio_id: row.portfolio_id || '',
      asset_id: row.asset_id || '',
      txn_type: row.txn_type || 'buy',
      quantity: String(row.quantity ?? ''),
      price: String(row.price ?? ''),
      fees: String(row.fees ?? '0'),
      trade_date: row.trade_date ? String(row.trade_date).slice(0, 10) : '',
      settlement_date: row.settlement_date ? String(row.settlement_date).slice(0, 10) : '',
      memo: row.memo || ''
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: Record<string, unknown> = {
      portfolio_id: form.portfolio_id,
      asset_id: form.asset_id,
      txn_type: form.txn_type,
      quantity: form.quantity,
      price: form.price,
      fees: form.fees || 0,
      trade_date: form.trade_date,
      settlement_date: form.settlement_date || null,
      memo: form.memo.trim() || undefined
    };

    try {
      if (editingId) {
        await api.transactions.update(editingId, payload);
        await alertSuccess('Transaction updated');
      } else {
        await api.transactions.create(payload);
        await alertSuccess('Draft transaction created');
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
      if (action === 'submit') await api.transactions.submit(id);
      if (action === 'approve') await api.transactions.approve(id);
      if (action === 'post') await api.transactions.post(id);
      if (action === 'reject') {
        const reason = window.prompt('Rejection reason');
        if (!reason?.trim()) {
          setBusyId(null);
          return;
        }
        await api.transactions.reject(id, { reason: reason.trim() });
      }
      await alertSuccess(`Transaction ${action}${action.endsWith('e') ? 'd' : 'ed'}`);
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
          Investment Transactions
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Buy/sell blotter with maker-checker workflow and local journal posting.
        </p>
      </div>

      {(can('transactions.create') || can('transactions.edit')) && (
        <form className="card-surface" style={{ padding: '1.25rem' }} onSubmit={save}>
          <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>
            {editingId ? 'Edit draft' : 'Create buy / sell'}
          </h2>
          <div className="form-grid">
            <label className="field">
              <span>Type</span>
              <select
                value={form.txn_type}
                onChange={(e) => setForm((f) => ({ ...f, txn_type: e.target.value }))}
              >
                <option value="buy">Buy</option>
                <option value="sell">Sell</option>
              </select>
            </label>
            <label className="field">
              <span>Portfolio</span>
              <select
                value={form.portfolio_id}
                onChange={(e) => setForm((f) => ({ ...f, portfolio_id: e.target.value }))}
                required
              >
                <option value="">Select…</option>
                {portfolios.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Asset</span>
              <select
                value={form.asset_id}
                onChange={(e) => setForm((f) => ({ ...f, asset_id: e.target.value }))}
                required
              >
                <option value="">Select…</option>
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Quantity</span>
              <input
                value={form.quantity}
                onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
                required
              />
            </label>
            <label className="field">
              <span>Price</span>
              <input
                value={form.price}
                onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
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
              <span>Trade date</span>
              <input
                type="date"
                value={form.trade_date}
                onChange={(e) => setForm((f) => ({ ...f, trade_date: e.target.value }))}
                required
              />
            </label>
            <label className="field">
              <span>Settlement date</span>
              <input
                type="date"
                value={form.settlement_date}
                onChange={(e) => setForm((f) => ({ ...f, settlement_date: e.target.value }))}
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
                <th>Type</th>
                <th>Portfolio</th>
                <th>Asset</th>
                <th className="num">Qty</th>
                <th className="num">Price</th>
                <th className="num">Net</th>
                <th className="num">P&amp;L</th>
                <th>Status</th>
                <th>Journal</th>
                <th>Actions</th>
              </tr>
            </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={11} style={{ color: 'var(--ink-muted)' }}>
                  No transactions yet.
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const selfCreated = row.created_by_id && user?.id === row.created_by_id;
                const busy = busyId === row.id;
                return (
                  <tr key={row.id}>
                    <td>{row.code}</td>
                    <td style={{ textTransform: 'uppercase' }}>{row.txn_type}</td>
                    <td>{row.portfolio?.code || '—'}</td>
                    <td>{row.asset?.code || '—'}</td>
                    <td className="num">{fmt(row.quantity, 6)}</td>
                    <td className="num">{fmt(row.price, 6)}</td>
                    <td className="num">{fmt(row.net_amount, 2)}</td>
                    <td className="num">
                      {row.realised_gain_loss == null ? '—' : fmt(row.realised_gain_loss, 2)}
                    </td>
                    <td>
                      <StatusBadge value={row.status} />
                    </td>
                    <td>{row.journal_entry?.entry_number || '—'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {row.status === 'draft' && can('transactions.edit') ? (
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
                        (selfCreated || !can('transactions.approve')) ? (
                          <span style={{ color: 'var(--ink-muted)', fontSize: 12 }}>
                            Waiting for another approver
                          </span>
                        ) : null}
                        {row.status === 'pending_approval' &&
                        can('transactions.approve') &&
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
                        {row.status === 'pending_approval' && can('transactions.reject') ? (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            disabled={busy}
                            onClick={() => void runAction(row.id, 'reject')}
                          >
                            Reject
                          </button>
                        ) : null}
                        {row.status === 'approved' && can('transactions.post') ? (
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
