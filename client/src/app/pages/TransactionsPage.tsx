import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import { alertError, alertSuccess, confirmAction } from '../utils/alerts';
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

function TypeBadge({ value }: { value: string }) {
  const side = String(value || '').toLowerCase();
  return <span className={`txn-side txn-side--${side}`}>{side || '—'}</span>;
}

/** Trim trailing zeros while keeping thousands separators. */
function fmtQty(n: unknown, maxDigits = 6) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  return v.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDigits
  });
}

function fmtMoney(n: unknown, currency?: string | null) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  const code = currency && /^[A-Z]{3}$/i.test(currency) ? currency.toUpperCase() : null;
  if (code) {
    try {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: code,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }).format(v);
    } catch {
      /* fall through */
    }
  }
  return v.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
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

function titleCaseAction(action: string) {
  return action.charAt(0).toUpperCase() + action.slice(1);
}

export const TransactionsPage: React.FC = () => {
  const { can, user } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [portfolios, setPortfolios] = useState<any[]>([]);
  const [assets, setAssets] = useState<any[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [detail, setDetail] = useState<any | null>(null);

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
      setDetail((prev: any | null) => {
        if (!prev) return null;
        return txns.find((t: any) => t.id === prev.id) ?? prev;
      });
    } catch (e: any) {
      await alertError('Transactions', e.message);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (!detail) return;
    document.body.classList.add('modal-open');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDetail(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('modal-open');
      window.removeEventListener('keydown', onKey);
    };
  }, [detail]);

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm);
  };

  const startEdit = (row: any) => {
    setDetail(null);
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
    const labels: Record<
      typeof action,
      { title: string; text: string; confirm: string }
    > = {
      submit: {
        title: 'Submit for approval?',
        text: 'This transaction will move to Pending Approval for a checker.',
        confirm: 'Yes, submit'
      },
      approve: {
        title: 'Approve this transaction?',
        text: 'Are you sure you want to approve this trade?',
        confirm: 'Yes, approve'
      },
      reject: {
        title: 'Reject this transaction?',
        text: 'The transaction will return for correction. You will be asked for a reason.',
        confirm: 'Yes, reject'
      },
      post: {
        title: 'Post this transaction?',
        text: 'Posting updates holdings and creates the journal entry.',
        confirm: 'Yes, post'
      }
    };

    const ok = await confirmAction(
      labels[action].title,
      labels[action].text,
      labels[action].confirm
    );
    if (!ok) return;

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
      await alertError(`${titleCaseAction(action)} failed`, err.message);
    } finally {
      setBusyId(null);
    }
  };

  const openDetail = (row: any) => setDetail(row);

  const renderWorkflowActions = (row: any) => {
    const selfCreated = row.created_by_id && user?.id === row.created_by_id;
    const busy = busyId === row.id;

    return (
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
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
          <span style={{ color: 'var(--ink-muted)', fontSize: 13 }}>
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
    );
  };

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div>
        <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
          Investment Transactions
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Buy/sell blotter with maker-checker workflow and local journal posting. Click a row for
          details and approvals.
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
                <th>Trade</th>
                <th>Deal</th>
                <th>Asset</th>
                <th className="num">Amount</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ color: 'var(--ink-muted)' }}>
                    No transactions yet.
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const currency = row.currency || row.asset?.currency;
                  return (
                    <tr
                      key={row.id}
                      className="is-clickable"
                      onClick={() => openDetail(row)}
                    >
                      <td>
                        <div className="cell-stack">
                          <span className="cell-stack__primary">{row.code}</span>
                          <span className="cell-stack__secondary">{fmtDate(row.trade_date)}</span>
                        </div>
                      </td>
                      <td>
                        <div className="cell-deal">
                          <TypeBadge value={row.txn_type} />
                          <div className="cell-stack">
                            <span className="cell-stack__primary">
                              {row.portfolio?.code || '—'}
                            </span>
                            <span className="cell-stack__secondary">
                              {row.portfolio?.name || 'Portfolio'}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="cell-stack">
                          <span className="cell-stack__primary">{row.asset?.code || '—'}</span>
                          <span className="cell-stack__secondary">
                            {row.asset?.name || 'Asset'}
                          </span>
                        </div>
                      </td>
                      <td className="num">
                        <div className="cell-stack" style={{ alignItems: 'flex-end' }}>
                          <span className="cell-stack__primary">
                            {fmtQty(row.quantity)} × {fmtQty(row.price)}
                          </span>
                          <span className="cell-stack__secondary">
                            Net {fmtMoney(row.net_amount, currency)}
                            {row.realised_gain_loss != null
                              ? ` · P&L ${fmtMoney(row.realised_gain_loss, currency)}`
                              : ''}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className="cell-stack">
                          <StatusBadge value={row.status} />
                          <span className="cell-stack__secondary">
                            {row.journal_entry?.entry_number
                              ? row.journal_entry.entry_number
                              : 'No journal'}
                          </span>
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
            aria-labelledby="txn-detail-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="trade-modal__hero">
              <div className="trade-modal__top">
                <div className="trade-modal__meta">
                  <TypeBadge value={detail.txn_type} />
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

              <h2 id="txn-detail-title" className="trade-modal__asset">
                {detail.asset?.name || detail.asset?.code || 'Untitled asset'}
                {detail.asset?.code && detail.asset?.name ? (
                  <span className="trade-modal__asset-code"> {detail.asset.code}</span>
                ) : null}
              </h2>
              <p className="trade-modal__story">
                {fmtQty(detail.quantity)} @{' '}
                {fmtMoney(detail.price, detail.currency || detail.asset?.currency)}
                {' · '}
                {fmtDate(detail.trade_date)}
                {detail.portfolio?.code ? ` · ${detail.portfolio.code}` : ''}
              </p>

              <div className="trade-modal__amount">
                <span className="trade-modal__amount-label">Net</span>
                <div className="trade-modal__amount-value">
                  {fmtMoney(detail.net_amount, detail.currency || detail.asset?.currency)}
                </div>
              </div>
            </div>

            <div className="trade-modal__body">
              <dl className="trade-modal__rows">
                <div>
                  <dt>Portfolio</dt>
                  <dd>
                    {detail.portfolio?.code || '—'}
                    {detail.portfolio?.name ? ` — ${detail.portfolio.name}` : ''}
                  </dd>
                </div>
                <div>
                  <dt>Fees</dt>
                  <dd>{fmtMoney(detail.fees, detail.currency || detail.asset?.currency)}</dd>
                </div>
                <div>
                  <dt>Gross</dt>
                  <dd>
                    {fmtMoney(detail.gross_amount, detail.currency || detail.asset?.currency)}
                  </dd>
                </div>
                <div>
                  <dt>P&amp;L</dt>
                  <dd>
                    {detail.realised_gain_loss == null
                      ? '—'
                      : fmtMoney(
                          detail.realised_gain_loss,
                          detail.currency || detail.asset?.currency
                        )}
                  </dd>
                </div>
                <div>
                  <dt>Journal</dt>
                  <dd>{detail.journal_entry?.entry_number || '—'}</dd>
                </div>
                {detail.settlement_date ? (
                  <div>
                    <dt>Settle</dt>
                    <dd>{fmtDate(detail.settlement_date)}</dd>
                  </div>
                ) : null}
                {detail.memo?.trim() ? (
                  <div>
                    <dt>Memo</dt>
                    <dd>{detail.memo}</dd>
                  </div>
                ) : null}
              </dl>
            </div>

            <div className="modal__footer trade-modal__footer">
              {renderWorkflowActions(detail)}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
