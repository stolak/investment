import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import { alertError, alertSuccess } from '../utils/alerts';
import { useAuth } from '../context/AuthContext';

function fmt(n: unknown, digits = 2) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  return v.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
}

function StatusBadge({ value }: { value: string }) {
  if (!value) return <span>—</span>;
  const s = String(value).toLowerCase();
  return (
    <span className={`status-pill status-pill--${s}`}>
      {String(value).replace(/_/g, ' ')}
    </span>
  );
}

export const NavPage: React.FC = () => {
  const { can, user } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [funds, setFunds] = useState<any[]>([]);
  const [form, setForm] = useState({
    fund_id: '',
    as_of_date: new Date().toISOString().slice(0, 10),
    total_assets: '',
    total_liabilities: '0',
    memo: ''
  });
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    try {
      const [navs, fnd] = await Promise.all([api.nav.list(), api.funds.list()]);
      setRows(navs);
      setFunds(fnd);
    } catch (e: any) {
      await alertError('NAV', e.message);
    }
  };

  useEffect(() => {
    void load();
  }, []);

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
            ? ` (computed assets ${fmt(created.computed_total_assets)})`
            : '')
      );
      setForm((f) => ({ ...f, total_assets: '', memo: '' }));
      await load();
    } catch (err: any) {
      await alertError('Create failed', err.message);
    }
  };

  const runAction = async (
    id: string,
    action: 'submit' | 'approve' | 'reject' | 'publish'
  ) => {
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
      await alertSuccess(`NAV ${action}${action === 'approve' ? 'd' : action === 'publish' ? 'ed' : 'ted'}`);
      await load();
    } catch (err: any) {
      await alertError(`${action} failed`, err.message);
    } finally {
      setBusyId(null);
    }
  };

  const canCreate = can('nav.create') || can('nav.calculate');
  const canSubmit = can('nav.edit') || can('nav.calculate');

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div>
        <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
          NAV Management
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Fund NAV drafts compute assets from completed valuations (override allowed). Publish
          writes unit price history. Unrealised P&amp;L is not auto-booked to GL in Phase 4.
        </p>
      </div>

      {canCreate && (
        <form className="card-surface" style={{ padding: '1.25rem' }} onSubmit={save}>
          <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>Create NAV draft</h2>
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
                    {f.code} — {f.name} (units {fmt(f.outstanding_units, 6)})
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
            <label className="field">
              <span>Total assets (optional override)</span>
              <input
                value={form.total_assets}
                onChange={(e) => setForm((f) => ({ ...f, total_assets: e.target.value }))}
                placeholder="Leave blank to sum valuations"
              />
            </label>
            <label className="field">
              <span>Total liabilities</span>
              <input
                value={form.total_liabilities}
                onChange={(e) => setForm((f) => ({ ...f, total_liabilities: e.target.value }))}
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
                <th>As of</th>
                <th className="num">Assets</th>
                <th className="num">NAV</th>
                <th className="num">Units</th>
                <th className="num">NAV/unit</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ color: 'var(--ink-muted)' }}>
                    No NAV records yet.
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
                      <td>{String(row.as_of_date || '').slice(0, 10)}</td>
                      <td className="num">{fmt(row.total_assets)}</td>
                      <td className="num">{fmt(row.net_asset_value)}</td>
                      <td className="num">{fmt(row.outstanding_units, 6)}</td>
                      <td className="num">{fmt(row.nav_per_unit, 6)}</td>
                    <td>
                      <StatusBadge value={row.status} />
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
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
                        {row.status === 'pending_approval' &&
                        (selfCreated || !can('nav.approve')) ? (
                          <span style={{ color: 'var(--ink-muted)', fontSize: 12 }}>
                            Waiting for another approver
                          </span>
                        ) : null}
                        {row.status === 'pending_approval' &&
                        can('nav.approve') &&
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
                        {row.status === 'pending_approval' &&
                        (can('nav.reject') || can('nav.approve')) ? (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            disabled={busy}
                            onClick={() => void runAction(row.id, 'reject')}
                          >
                            Reject
                          </button>
                        ) : null}
                        {row.status === 'approved' &&
                        (can('nav.approve') || can('nav.post')) ? (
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
