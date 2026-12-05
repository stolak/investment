import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import { alertError, alertSuccess } from '../utils/alerts';
import { useAuth } from '../context/AuthContext';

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

export const InvestorsPage: React.FC = () => {
  const { can } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [funds, setFunds] = useState<any[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [unitHolders, setUnitHolders] = useState<any[]>([]);
  const [uhForm, setUhForm] = useState({ fund_id: '', notes: '' });
  const [q, setQ] = useState('');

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
    if (!editingId) return;
    try {
      await api.unitHolders.create(editingId, {
        fund_id: uhForm.fund_id,
        notes: uhForm.notes.trim() || undefined
      });
      await alertSuccess('Unit holder account opened');
      setUhForm({ fund_id: '', notes: '' });
      const detail = await api.investors.get(editingId);
      setUnitHolders(detail.unit_holders || []);
      await load();
    } catch (err: any) {
      await alertError('Unit holder failed', err.message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div>
        <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
          Investors
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Investor masters, KYC details, and fund unit-holder accounts.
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
              <span>Legal name</span>
              <input
                value={form.legal_name}
                onChange={(e) => setForm((f) => ({ ...f, legal_name: e.target.value }))}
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
              <span>Phone</span>
              <input
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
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
            <label className="field">
              <span>Tax ID</span>
              <input
                value={form.tax_id}
                onChange={(e) => setForm((f) => ({ ...f, tax_id: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>ID type</span>
              <input
                value={form.id_type}
                onChange={(e) => setForm((f) => ({ ...f, id_type: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>ID number</span>
              <input
                value={form.id_number}
                onChange={(e) => setForm((f) => ({ ...f, id_number: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Country</span>
              <input
                value={form.country}
                onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Address</span>
              <input
                value={form.address_line1}
                onChange={(e) => setForm((f) => ({ ...f, address_line1: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>City</span>
              <input
                value={form.city}
                onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>State</span>
              <input
                value={form.state}
                onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Bank name</span>
              <input
                value={form.bank_name}
                onChange={(e) => setForm((f) => ({ ...f, bank_name: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Account name</span>
              <input
                value={form.bank_account_name}
                onChange={(e) => setForm((f) => ({ ...f, bank_account_name: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Account number</span>
              <input
                value={form.bank_account_number}
                onChange={(e) => setForm((f) => ({ ...f, bank_account_number: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Sort code</span>
              <input
                value={form.bank_sort_code}
                onChange={(e) => setForm((f) => ({ ...f, bank_sort_code: e.target.value }))}
              />
            </label>
            <label className="field" style={{ gridColumn: '1 / -1' }}>
              <span>Notes</span>
              <textarea
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                rows={2}
              />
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
                {unitHolders.map((uh) => (
                  <tr key={uh.id}>
                    <td>{uh.account_number}</td>
                    <td>
                      <div className="cell-stack">
                        <span className="cell-stack__primary">{uh.fund?.code || uh.fund_id}</span>
                        {uh.fund?.name ? <span className="muted">{uh.fund.name}</span> : null}
                      </div>
                    </td>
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
              <tr key={row.id}>
                <td>{row.code}</td>
                <td>{row.full_name}</td>
                <td style={{ textTransform: 'capitalize' }}>{row.type}</td>
                <td>
                  <StatusBadge value={row.kyc_status} />
                </td>
                <td>
                  <StatusBadge value={row.status} />
                </td>
                <td>
                  {can('investors.edit') ? (
                    <button type="button" className="btn btn-ghost" onClick={() => void startEdit(row)}>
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
