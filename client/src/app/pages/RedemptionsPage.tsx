import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../utils/api';
import { alertError, alertSuccess, confirmAction } from '../utils/alerts';
import { useAuth } from '../context/AuthContext';
import { ROUTES, setRouteInLocation } from '../routes';

const today = () => new Date().toISOString().slice(0, 10);

const emptyForm = {
  investor_id: '',
  fund_id: '',
  units: '',
  unit_price: '',
  fees: '0',
  dealing_date: today(),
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

function SideBadge({ side }: { side: 'sub' | 'red' }) {
  return <span className={`txn-side txn-side--${side}`}>{side}</span>;
}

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

function fundCurrency(rowOrFund: any) {
  return rowOrFund?.base_currency || rowOrFund?.currency || null;
}

export const RedemptionsPage: React.FC = () => {
  const { can, user } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [investors, setInvestors] = useState<any[]>([]);
  const [funds, setFunds] = useState<any[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [publishedPrice, setPublishedPrice] = useState<number | null>(null);
  const [priceAsOf, setPriceAsOf] = useState<string | null>(null);
  const [priceLoading, setPriceLoading] = useState(false);
  const [priceMissing, setPriceMissing] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [detail, setDetail] = useState<any | null>(null);

  const selectedFund = funds.find((f) => f.id === form.fund_id);
  const currency = fundCurrency(selectedFund) || 'NGN';

  const load = async () => {
    try {
      const [reds, inv, fnd] = await Promise.all([
        api.redemptions.list(),
        api.investors.list(),
        api.funds.list()
      ]);
      setRows(reds);
      setInvestors(inv);
      setFunds(fnd);
      setDetail((prev: any | null) => {
        if (!prev) return null;
        return reds.find((r: any) => r.id === prev.id) ?? prev;
      });
    } catch (e: any) {
      await alertError('Redemptions', e.message);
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

  useEffect(() => {
    if (!form.fund_id) {
      setPublishedPrice(null);
      setPriceAsOf(null);
      setPriceMissing(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setPriceLoading(true);
      try {
        const res = await api.unitPrices.forFund(
          form.fund_id,
          form.dealing_date || undefined
        );
        if (cancelled) return;
        const price = res?.unit_price?.price;
        if (price != null && Number(price) > 0) {
          setPublishedPrice(Number(price));
          setPriceAsOf(
            res.unit_price.as_of_date
              ? String(res.unit_price.as_of_date).slice(0, 10)
              : null
          );
          setPriceMissing(false);
          setForm((f) =>
            f.fund_id === form.fund_id ? { ...f, unit_price: String(price) } : f
          );
        } else {
          setPublishedPrice(null);
          setPriceAsOf(null);
          setPriceMissing(true);
          setForm((f) =>
            f.fund_id === form.fund_id && !editingId ? { ...f, unit_price: '' } : f
          );
        }
      } catch {
        if (!cancelled) {
          setPublishedPrice(null);
          setPriceMissing(true);
        }
      } finally {
        if (!cancelled) setPriceLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [form.fund_id, form.dealing_date]);

  const amountPreview = useMemo(() => {
    const units = Number(form.units);
    const price = Number(form.unit_price);
    const fees = Number(form.fees) || 0;
    if (!Number.isFinite(units) || !Number.isFinite(price) || price <= 0 || units <= 0)
      return null;
    const gross = units * price;
    return { gross, net: gross - fees };
  }, [form.units, form.unit_price, form.fees]);

  const resetForm = () => {
    setEditingId(null);
    setForm({ ...emptyForm, dealing_date: today() });
    setPublishedPrice(null);
    setPriceMissing(false);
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
    setForm({
      investor_id: row.unit_holder?.investor_id || '',
      fund_id: row.unit_holder?.fund_id || '',
      units: String(row.units ?? ''),
      unit_price: String(row.unit_price ?? ''),
      fees: String(row.fees ?? '0'),
      dealing_date: row.dealing_date ? String(row.dealing_date).slice(0, 10) : today(),
      memo: row.memo || ''
    });
    setFormOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (priceMissing && !form.unit_price) {
      await alertError(
        'No published NAV',
        'Publish a NAV for this fund first, or enter an override unit price.'
      );
      return;
    }
    const payload: Record<string, unknown> = {
      investor_id: form.investor_id,
      fund_id: form.fund_id,
      units: form.units,
      fees: form.fees || 0,
      dealing_date: form.dealing_date,
      memo: form.memo.trim() || undefined
    };
    if (form.unit_price) payload.unit_price = form.unit_price;
    try {
      if (editingId) {
        await api.redemptions.update(editingId, payload);
        await alertSuccess('Redemption updated');
      } else {
        await api.redemptions.create(payload);
        await alertSuccess('Draft redemption created');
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
        text: 'This redemption will move to Pending Approval for a checker.',
        confirm: 'Yes, submit'
      },
      approve: {
        title: 'Approve this redemption?',
        text: 'Are you sure you want to approve this redemption?',
        confirm: 'Yes, approve'
      },
      reject: {
        title: 'Reject this redemption?',
        text: 'The redemption will return for correction. You will be asked for a reason.',
        confirm: 'Yes, reject'
      },
      post: {
        title: 'Post this redemption?',
        text: 'Posting updates unit holdings and creates the journal entry.',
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
      if (action === 'submit') await api.redemptions.submit(id);
      if (action === 'approve') await api.redemptions.approve(id);
      if (action === 'post') await api.redemptions.post(id);
      if (action === 'reject') {
        const reason = window.prompt('Rejection reason');
        if (!reason?.trim()) {
          setBusyId(null);
          return;
        }
        await api.redemptions.reject(id, { reason: reason.trim() });
      }
      await alertSuccess(`Redemption ${action}${action.endsWith('e') ? 'd' : 'ed'}`);
      await load();
    } catch (err: any) {
      await alertError(`${titleCaseAction(action)} failed`, err.message);
    } finally {
      setBusyId(null);
    }
  };

  const renderWorkflowActions = (row: any) => {
    const selfCreated = row.created_by_id && user?.id === row.created_by_id;
    const busy = busyId === row.id;

    return (
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {row.status === 'draft' && can('redemptions.edit') ? (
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
        (selfCreated || !can('redemptions.approve')) ? (
          <span style={{ color: 'var(--ink-muted)', fontSize: 13 }}>
            Waiting for another approver
          </span>
        ) : null}

        {row.status === 'pending_approval' &&
        can('redemptions.approve') &&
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

        {row.status === 'pending_approval' && can('redemptions.reject') ? (
          <button
            type="button"
            className="btn btn-ghost"
            disabled={busy}
            onClick={() => void runAction(row.id, 'reject')}
          >
            Reject
          </button>
        ) : null}

        {row.status === 'approved' && can('redemptions.post') ? (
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

  const canWrite = can('redemptions.create') || can('redemptions.edit');

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div className="page-header-row">
        <div>
          <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
            Redemptions
          </h1>
          <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
            Unit redemptions default to published NAV. Click a row for details and approvals.
          </p>
        </div>
        {canWrite ? (
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            New redemption
          </button>
        ) : null}
      </div>

      <div className="card-surface" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Dealing</th>
                <th>Deal</th>
                <th>Investor</th>
                <th className="num">Proceeds</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ color: 'var(--ink-muted)' }}>
                    No redemptions yet.
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const ccy = fundCurrency(row.unit_holder?.fund);
                  return (
                    <tr
                      key={row.id}
                      className="is-clickable"
                      onClick={() => setDetail(row)}
                    >
                      <td>
                        <div className="cell-stack">
                          <span className="cell-stack__primary">{row.code}</span>
                          <span className="cell-stack__secondary">{fmtDate(row.dealing_date)}</span>
                        </div>
                      </td>
                      <td>
                        <div className="cell-deal">
                          <SideBadge side="red" />
                          <div className="cell-stack">
                            <span className="cell-stack__primary">
                              {row.unit_holder?.fund?.code || '—'}
                            </span>
                            <span className="cell-stack__secondary">
                              {row.unit_holder?.fund?.name || 'Fund'}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="cell-stack">
                          <span className="cell-stack__primary">
                            {row.unit_holder?.investor?.code || '—'}
                          </span>
                          <span className="cell-stack__secondary">
                            {row.unit_holder?.investor?.full_name || 'Investor'}
                          </span>
                        </div>
                      </td>
                      <td className="num">
                        <div className="cell-stack" style={{ alignItems: 'flex-end' }}>
                          <span className="cell-stack__primary">
                            Net {fmtMoney(row.net_amount, ccy)}
                          </span>
                          <span className="cell-stack__secondary">
                            {fmtQty(row.units)} @ {fmtQty(row.unit_price)}
                            {' · '}
                            Gross {fmtMoney(row.gross_amount, ccy)}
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
            aria-labelledby="red-form-title"
            onClick={(e) => e.stopPropagation()}
          >
            <form className="trade-form trade-form--modal" onSubmit={save}>
              <div className="trade-form__header">
                <div>
                  <h2 id="red-form-title" className="trade-form__title">
                    {editingId ? 'Edit draft' : 'New redemption'}
                  </h2>
                  <p className="trade-form__subtitle">
                    Draft first, then submit for maker-checker approval.
                  </p>
                </div>
                <div className="trade-form__header-actions">
                  <SideBadge side="red" />
                  <button type="button" className="btn btn-ghost" onClick={closeForm}>
                    Close
                  </button>
                </div>
              </div>

              {priceMissing && form.fund_id ? (
                <div
                  style={{
                    margin: '0 1.25rem 0.5rem',
                    padding: '0.75rem 1rem',
                    borderRadius: 10,
                    background: 'color-mix(in srgb, #b45309 12%, transparent)',
                    border: '1px solid color-mix(in srgb, #b45309 35%, transparent)'
                  }}
                >
                  No published NAV for this fund.{' '}
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: 0, textDecoration: 'underline' }}
                    onClick={() => setRouteInLocation(ROUTES.NAV)}
                  >
                    Go to NAV Management →
                  </button>
                </div>
              ) : null}

              <div className="trade-form__sections">
                <section className="trade-form__section">
                  <h3 className="trade-form__section-title">Parties</h3>
                  <div className="trade-form__grid trade-form__grid--2">
                    <label className="field">
                      <span>Investor</span>
                      <select
                        value={form.investor_id}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, investor_id: e.target.value }))
                        }
                        required
                      >
                        <option value="">Select investor…</option>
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
                        <option value="">Select fund…</option>
                        {funds.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.code} — {f.name}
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
                      <span>Units</span>
                      <input
                        inputMode="decimal"
                        placeholder="0"
                        value={form.units}
                        onChange={(e) => setForm((f) => ({ ...f, units: e.target.value }))}
                        required
                      />
                    </label>
                    <label className="field">
                      <span>Unit price</span>
                      <div className="input-with-suffix">
                        <input
                          inputMode="decimal"
                          placeholder={priceLoading ? 'Loading…' : 'From published NAV'}
                          value={form.unit_price}
                          onChange={(e) =>
                            setForm((f) => ({ ...f, unit_price: e.target.value }))
                          }
                        />
                        <span className="input-with-suffix__tag">/ unit</span>
                      </div>
                      <span className="trade-form__hint" style={{ marginTop: 4, display: 'block' }}>
                        {publishedPrice != null
                          ? `From published NAV${priceAsOf ? ` (${priceAsOf})` : ''} — override if permitted`
                          : 'Leave blank to use published NAV on save'}
                      </span>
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
                      <strong>
                        {amountPreview ? fmtMoney(amountPreview.gross, currency) : '—'}
                      </strong>
                    </div>
                    <div>
                      <span className="trade-form__preview-label">Net (excl. fees)</span>
                      <strong className="trade-form__preview-net">
                        {amountPreview ? fmtMoney(amountPreview.net, currency) : '—'}
                      </strong>
                    </div>
                  </div>
                </section>

                <section className="trade-form__section">
                  <h3 className="trade-form__section-title">Dates & note</h3>
                  <div className="trade-form__grid trade-form__grid--dates">
                    <label className="field">
                      <span>Dealing date</span>
                      <input
                        type="date"
                        value={form.dealing_date}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, dealing_date: e.target.value }))
                        }
                        required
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
            aria-labelledby="red-detail-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="trade-modal__hero">
              <div className="trade-modal__top">
                <div className="trade-modal__meta">
                  <SideBadge side="red" />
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

              <h2 id="red-detail-title" className="trade-modal__asset">
                {detail.unit_holder?.investor?.full_name ||
                  detail.unit_holder?.investor?.code ||
                  'Investor'}
                {detail.unit_holder?.investor?.code ? (
                  <span className="trade-modal__asset-code">
                    {' '}
                    {detail.unit_holder.investor.code}
                  </span>
                ) : null}
              </h2>
              <p className="trade-modal__story">
                {fmtQty(detail.units)} units @ {fmtQty(detail.unit_price)}
                {' · '}
                {fmtDate(detail.dealing_date)}
                {detail.unit_holder?.fund?.code ? ` · ${detail.unit_holder.fund.code}` : ''}
              </p>

              <div className="trade-modal__amount">
                <span className="trade-modal__amount-label">Net</span>
                <div className="trade-modal__amount-value">
                  {fmtMoney(detail.net_amount, fundCurrency(detail.unit_holder?.fund))}
                </div>
              </div>
            </div>

            <div className="trade-modal__body">
              <dl className="trade-modal__rows">
                <div>
                  <dt>Fund</dt>
                  <dd>
                    {detail.unit_holder?.fund?.code || '—'}
                    {detail.unit_holder?.fund?.name
                      ? ` — ${detail.unit_holder.fund.name}`
                      : ''}
                  </dd>
                </div>
                <div>
                  <dt>Gross</dt>
                  <dd>
                    {fmtMoney(detail.gross_amount, fundCurrency(detail.unit_holder?.fund))}
                  </dd>
                </div>
                <div>
                  <dt>Fees</dt>
                  <dd>
                    {fmtMoney(detail.fees, fundCurrency(detail.unit_holder?.fund))}
                  </dd>
                </div>
                <div>
                  <dt>Journal</dt>
                  <dd>{detail.journal_entry?.entry_number || '—'}</dd>
                </div>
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