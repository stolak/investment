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

function addDaysIso(isoDate: string, days: number) {
  if (!isoDate) return '';
  const d = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function previewNet(txnType: string, quantity: string, price: string, fees: string) {
  const q = Number(quantity);
  const p = Number(price);
  const f = Number(fees || 0);
  if (!Number.isFinite(q) || !Number.isFinite(p) || q <= 0 || p < 0) return null;
  const gross = q * p;
  const fee = Number.isFinite(f) ? f : 0;
  const net = txnType === 'sell' ? gross - fee : gross + fee;
  return { gross, net, fee };
}

export const TransactionsPage: React.FC = () => {
  const { can, user } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [portfolios, setPortfolios] = useState<any[]>([]);
  const [assets, setAssets] = useState<any[]>([]);
  const [form, setForm] = useState(() => ({
    ...emptyForm,
    settlement_date: addDaysIso(emptyForm.trade_date, 1)
  }));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [detail, setDetail] = useState<any | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [settleTouched, setSettleTouched] = useState(false);

  const selectedAsset = assets.find((a) => a.id === form.asset_id);
  const selectedPortfolio = portfolios.find((p) => p.id === form.portfolio_id);
  const currency =
    selectedAsset?.currency || selectedPortfolio?.base_currency || selectedPortfolio?.baseCurrency || 'NGN';
  const amounts = previewNet(form.txn_type, form.quantity, form.price, form.fees);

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
    setSettleTouched(false);
    const trade = new Date().toISOString().slice(0, 10);
    setForm({
      ...emptyForm,
      trade_date: trade,
      settlement_date: addDaysIso(trade, 1)
    });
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
    setSettleTouched(true);
    const trade = row.trade_date ? String(row.trade_date).slice(0, 10) : '';
    setForm({
      portfolio_id: row.portfolio_id || '',
      asset_id: row.asset_id || '',
      txn_type: row.txn_type || 'buy',
      quantity: String(row.quantity ?? ''),
      price: String(row.price ?? ''),
      fees: String(row.fees ?? '0'),
      trade_date: trade,
      settlement_date: row.settlement_date
        ? String(row.settlement_date).slice(0, 10)
        : addDaysIso(trade, 1),
      memo: row.memo || ''
    });
    setFormOpen(true);
  };

  const setTradeDate = (value: string) => {
    setForm((f) => ({
      ...f,
      trade_date: value,
      settlement_date: settleTouched ? f.settlement_date : addDaysIso(value, 1)
    }));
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
      setFormOpen(false);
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

  const canWrite = can('transactions.create') || can('transactions.edit');

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div className="page-header-row">
        <div>
          <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
            Investment Transactions
          </h1>
          <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
            Buy/sell blotter with maker-checker workflow. Click a row for details and approvals.
          </p>
        </div>
        {canWrite ? (
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            New trade
          </button>
        ) : null}
      </div>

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
            aria-labelledby="txn-form-title"
            onClick={(e) => e.stopPropagation()}
          >
            <form className="trade-form trade-form--modal" onSubmit={save}>
              <div className="trade-form__header">
                <div>
                  <h2 id="txn-form-title" className="trade-form__title">
                    {editingId ? 'Edit draft' : 'New trade'}
                  </h2>
                  <p className="trade-form__subtitle">
                    Draft first, then submit for maker-checker approval.
                  </p>
                </div>
                <div className="trade-form__header-actions">
                  <div className="trade-form__side" role="group" aria-label="Trade side">
                    <button
                      type="button"
                      className={`trade-form__side-btn${form.txn_type === 'buy' ? ' is-active is-buy' : ''}`}
                      onClick={() => setForm((f) => ({ ...f, txn_type: 'buy' }))}
                    >
                      Buy
                    </button>
                    <button
                      type="button"
                      className={`trade-form__side-btn${form.txn_type === 'sell' ? ' is-active is-sell' : ''}`}
                      onClick={() => setForm((f) => ({ ...f, txn_type: 'sell' }))}
                    >
                      Sell
                    </button>
                  </div>
                  <button type="button" className="btn btn-ghost" onClick={closeForm}>
                    Close
                  </button>
                </div>
              </div>

              <div className="trade-form__sections">
                <section className="trade-form__section">
                  <h3 className="trade-form__section-title">Deal</h3>
                  <div className="trade-form__grid trade-form__grid--2">
                    <label className="field">
                      <span>Portfolio</span>
                      <select
                        value={form.portfolio_id}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, portfolio_id: e.target.value }))
                        }
                        required
                      >
                        <option value="">Select portfolio…</option>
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
                        <option value="">Select asset…</option>
                        {assets.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.code} — {a.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </section>

                <section className="trade-form__section">
                  <h3 className="trade-form__section-title">
                    Economics
                    <span className="trade-form__currency">{String(currency).toUpperCase()}</span>
                  </h3>
                  <div className="trade-form__grid trade-form__grid--3">
                    <label className="field">
                      <span>Quantity</span>
                      <input
                        inputMode="decimal"
                        placeholder="0"
                        value={form.quantity}
                        onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
                        required
                      />
                    </label>
                    <label className="field">
                      <span>Price</span>
                      <div className="input-with-suffix">
                        <input
                          inputMode="decimal"
                          placeholder="0.00"
                          value={form.price}
                          onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                          required
                        />
                        <span className="input-with-suffix__tag">
                          {String(currency).toUpperCase()}
                        </span>
                      </div>
                    </label>
                    <label className="field">
                      <span>Fees</span>
                      <div className="input-with-suffix">
                        <input
                          inputMode="decimal"
                          placeholder="0.00"
                          value={form.fees}
                          onChange={(e) => setForm((f) => ({ ...f, fees: e.target.value }))}
                        />
                        <span className="input-with-suffix__tag">
                          {String(currency).toUpperCase()}
                        </span>
                      </div>
                    </label>
                  </div>
                  <div className="trade-form__preview" aria-live="polite">
                    <div>
                      <span className="trade-form__preview-label">Gross</span>
                      <strong>{amounts ? fmtMoney(amounts.gross, currency) : '—'}</strong>
                    </div>
                    <div>
                      <span className="trade-form__preview-label">
                        Net {form.txn_type === 'buy' ? '(incl. fees)' : '(excl. fees)'}
                      </span>
                      <strong className="trade-form__preview-net">
                        {amounts ? fmtMoney(amounts.net, currency) : '—'}
                      </strong>
                    </div>
                  </div>
                </section>

                <section className="trade-form__section">
                  <h3 className="trade-form__section-title">Dates & note</h3>
                  <div className="trade-form__grid trade-form__grid--dates">
                    <label className="field">
                      <span>Trade date</span>
                      <input
                        type="date"
                        value={form.trade_date}
                        onChange={(e) => setTradeDate(e.target.value)}
                        required
                      />
                    </label>
                    <label className="field">
                      <span>
                        Settlement <em className="trade-form__hint">T+1 default</em>
                      </span>
                      <input
                        type="date"
                        value={form.settlement_date}
                        onChange={(e) => {
                          setSettleTouched(true);
                          setForm((f) => ({ ...f, settlement_date: e.target.value }));
                        }}
                      />
                    </label>
                    <label className="field trade-form__memo">
                      <span>Memo</span>
                      <input
                        value={form.memo}
                        placeholder="Optional note"
                        onChange={(e) => setForm((f) => ({ ...f, memo: e.target.value }))}
                      />
                    </label>
                  </div>
                </section>
              </div>

              <div className="trade-form__footer">
                <button type="button" className="btn btn-ghost" onClick={closeForm}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingId ? 'Save draft' : 'Create draft'}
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
