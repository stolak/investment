import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import { alertError, alertSuccess, confirmAction } from '../utils/alerts';
import { useAuth } from '../context/AuthContext';

function StatusBadge({ value }: { value: string }) {
  if (!value) return <span>—</span>;
  const s = String(value).toLowerCase();
  return (
    <span className={`status-pill status-pill--${s}`}>
      {String(value).replace(/_/g, ' ')}
    </span>
  );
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

function fundCurrency(fund: any) {
  return fund?.base_currency || fund?.currency || null;
}

const emptyForm = {
  fund_id: '',
  as_of_date: new Date().toISOString().slice(0, 10),
  total_assets: '',
  total_liabilities: '0',
  memo: ''
};

export const NavPage: React.FC = () => {
  const { can, user } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [funds, setFunds] = useState<any[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [detail, setDetail] = useState<any | null>(null);

  const selectedFund = funds.find((f) => f.id === form.fund_id);
  const currency = fundCurrency(selectedFund) || 'NGN';

  const load = async () => {
    try {
      const [navs, fnd] = await Promise.all([api.nav.list(), api.funds.list()]);
      setRows(navs);
      setFunds(fnd);
      setDetail((prev: any | null) => {
        if (!prev) return null;
        return navs.find((n: any) => n.id === prev.id) ?? prev;
      });
    } catch (e: any) {
      await alertError('NAV', e.message);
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
    setForm({
      ...emptyForm,
      as_of_date: new Date().toISOString().slice(0, 10)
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

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const body: Record<string, unknown> = {
        fund_id: form.fund_id,
        as_of_date: form.as_of_date,
        total_liabilities: form.total_liabilities || '0',
        memo: form.memo.trim() || undefined
      };
      if (form.total_assets.trim()) body.total_assets = form.total_assets.trim();
      const created = await api.nav.create(body);
      await alertSuccess(
        `NAV ${created.code} draft created` +
          (created.computed_total_assets != null
            ? ` (computed assets ${fmtMoney(created.computed_total_assets, currency)})`
            : '')
      );
      setFormOpen(false);
      resetForm();
      await load();
    } catch (err: any) {
      await alertError('Create failed', err.message);
    }
  };

  const runAction = async (
    id: string,
    action: 'submit' | 'approve' | 'reject' | 'publish'
  ) => {
    const labels: Record<
      typeof action,
      { title: string; text: string; confirm: string }
    > = {
      submit: {
        title: 'Submit for approval?',
        text: 'This NAV draft will move to Pending Approval for a checker.',
        confirm: 'Yes, submit'
      },
      approve: {
        title: 'Approve this NAV?',
        text: 'Are you sure you want to approve this NAV calculation?',
        confirm: 'Yes, approve'
      },
      reject: {
        title: 'Reject this NAV?',
        text: 'The NAV will return for correction. You will be asked for a reason.',
        confirm: 'Yes, reject'
      },
      publish: {
        title: 'Publish this NAV?',
        text: 'Publishing writes unit price history for subscriptions and redemptions.',
        confirm: 'Yes, publish'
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
      if (action === 'submit') await api.nav.submit(id);
      if (action === 'approve') await api.nav.approve(id);
      if (action === 'publish') await api.nav.publish(id);
      if (action === 'reject') {
        const reason = window.prompt('Rejection reason');
        if (!reason?.trim()) {
          setBusyId(null);
          return;
        }
        await api.nav.reject(id, { reason: reason.trim() });
      }
      await alertSuccess(
        `NAV ${action}${action === 'approve' ? 'd' : action === 'publish' ? 'ed' : 'ted'}`
      );
      await load();
    } catch (err: any) {
      await alertError(`${titleCaseAction(action)} failed`, err.message);
    } finally {
      setBusyId(null);
    }
  };

  const canCreate = can('nav.create') || can('nav.calculate');
  const canSubmit = can('nav.edit') || can('nav.calculate');

  const renderWorkflowActions = (row: any) => {
    const selfCreated = row.created_by_id && user?.id === row.created_by_id;
    const busy = busyId === row.id;

    return (
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {(row.status === 'draft' || row.status === 'rejected') && canSubmit ? (
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => void runAction(row.id, 'submit')}
          >
            Submit
          </button>
        ) : null}

        {row.status === 'pending_approval' && (selfCreated || !can('nav.approve')) ? (
          <span style={{ color: 'var(--ink-muted)', fontSize: 13 }}>
            Waiting for another approver
          </span>
        ) : null}

        {row.status === 'pending_approval' && can('nav.approve') && !selfCreated ? (
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => void runAction(row.id, 'approve')}
          >
            Approve
          </button>
        ) : null}

        {row.status === 'pending_approval' && (can('nav.reject') || can('nav.approve')) ? (
          <button
            type="button"
            className="btn btn-ghost"
            disabled={busy}
            onClick={() => void runAction(row.id, 'reject')}
          >
            Reject
          </button>
        ) : null}

        {row.status === 'approved' && (can('nav.approve') || can('nav.post')) ? (
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => void runAction(row.id, 'publish')}
          >
            Publish
          </button>
        ) : null}
      </div>
    );
  };

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div className="page-header-row">
        <div>
          <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
            NAV Management
          </h1>
          <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
            Fund NAV drafts compute assets from valuations (override allowed). Click a row for
            details. Publish writes unit price history.
          </p>
        </div>
        {canCreate ? (
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            New NAV draft
          </button>
        ) : null}
      </div>

      <div className="card-surface" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Record</th>
                <th>Fund</th>
                <th className="num">NAV</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ color: 'var(--ink-muted)' }}>
                    No NAV records yet.
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const ccy = fundCurrency(row.fund);
                  return (
                    <tr
                      key={row.id}
                      className="is-clickable"
                      onClick={() => setDetail(row)}
                    >
                      <td>
                        <div className="cell-stack">
                          <span className="cell-stack__primary">{row.code}</span>
                          <span className="cell-stack__secondary">{fmtDate(row.as_of_date)}</span>
                        </div>
                      </td>
                      <td>
                        <div className="cell-stack">
                          <span className="cell-stack__primary">{row.fund?.code || '—'}</span>
                          <span className="cell-stack__secondary">
                            {row.fund?.name || 'Fund'}
                          </span>
                        </div>
                      </td>
                      <td className="num">
                        <div className="cell-stack" style={{ alignItems: 'flex-end' }}>
                          <span className="cell-stack__primary">
                            {fmtMoney(row.net_asset_value, ccy)}
                          </span>
                          <span className="cell-stack__secondary">
                            {fmtQty(row.outstanding_units)} units · {fmtQty(row.nav_per_unit)}/unit
                          </span>
                        </div>
                      </td>
                      <td>
                        <StatusBadge value={row.status} />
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
            aria-labelledby="nav-form-title"
            onClick={(e) => e.stopPropagation()}
          >
            <form className="trade-form trade-form--modal" onSubmit={save}>
              <div className="trade-form__header">
                <div>
                  <h2 id="nav-form-title" className="trade-form__title">
                    New NAV draft
                  </h2>
                  <p className="trade-form__subtitle">
                    Leave assets blank to sum completed valuations; then submit for approval.
                  </p>
                </div>
                <button type="button" className="btn btn-ghost" onClick={closeForm}>
                  Close
                </button>
              </div>

              <div className="trade-form__sections">
                <section className="trade-form__section">
                  <h3 className="trade-form__section-title">Fund & date</h3>
                  <div className="trade-form__grid trade-form__grid--2">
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
                            {f.code} — {f.name} (units {fmtQty(f.outstanding_units)})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      <span>As of</span>
                      <input
                        type="date"
                        value={form.as_of_date}
                        onChange={(e) => setForm((f) => ({ ...f, as_of_date: e.target.value }))}
                        required
                      />
                    </label>
                  </div>
                </section>

                <section className="trade-form__section">
                  <h3 className="trade-form__section-title">
                    Balances
                    <span className="trade-form__currency">{String(currency).toUpperCase()}</span>
                  </h3>
                  <div className="trade-form__grid trade-form__grid--2">
                    <label className="field">
                      <span>Total assets (optional override)</span>
                      <input
                        inputMode="decimal"
                        value={form.total_assets}
                        onChange={(e) => setForm((f) => ({ ...f, total_assets: e.target.value }))}
                        placeholder="Leave blank to sum valuations"
                      />
                    </label>
                    <label className="field">
                      <span>Total liabilities</span>
                      <input
                        inputMode="decimal"
                        value={form.total_liabilities}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, total_liabilities: e.target.value }))
                        }
                      />
                    </label>
                  </div>
                </section>

                <section className="trade-form__section">
                  <h3 className="trade-form__section-title">Note</h3>
                  <label className="field trade-form__memo">
                    <span>Memo</span>
                    <input
                      value={form.memo}
                      placeholder="Optional note"
                      onChange={(e) => setForm((f) => ({ ...f, memo: e.target.value }))}
                    />
                  </label>
                </section>
              </div>

              <div className="trade-form__footer">
                <button type="button" className="btn btn-ghost" onClick={closeForm}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Create draft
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
            aria-labelledby="nav-detail-title"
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

              <h2 id="nav-detail-title" className="trade-modal__asset">
                {detail.fund?.name || detail.fund?.code || 'Fund'}
                {detail.fund?.code && detail.fund?.name ? (
                  <span className="trade-modal__asset-code"> {detail.fund.code}</span>
                ) : null}
              </h2>
              <p className="trade-modal__story">
                As of {fmtDate(detail.as_of_date)}
                {' · '}
                {fmtQty(detail.outstanding_units)} units outstanding
              </p>

              <div className="trade-modal__amount">
                <span className="trade-modal__amount-label">NAV / unit</span>
                <div className="trade-modal__amount-value">
                  {fmtMoney(detail.nav_per_unit, fundCurrency(detail.fund))}
                </div>
              </div>
            </div>

            <div className="trade-modal__body">
              <dl className="trade-modal__rows">
                <div>
                  <dt>Total assets</dt>
                  <dd>{fmtMoney(detail.total_assets, fundCurrency(detail.fund))}</dd>
                </div>
                <div>
                  <dt>Liabilities</dt>
                  <dd>
                    {fmtMoney(detail.total_liabilities, fundCurrency(detail.fund))}
                  </dd>
                </div>
                <div>
                  <dt>Net asset value</dt>
                  <dd>{fmtMoney(detail.net_asset_value, fundCurrency(detail.fund))}</dd>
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