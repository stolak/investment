import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import { alertError, alertSuccess } from '../utils/alerts';
import { useAuth } from '../context/AuthContext';
import { ROUTES, setRouteInLocation } from '../routes';
import { RolesPanel } from './RolesPage';

type PageTab = 'users' | 'roles';

const emptyForm = {
  username: '',
  full_name: '',
  role: 'viewer',
  password: '',
  email: '',
  phone: '',
  department: '',
  status: 'active'
};

const UsersPanel: React.FC = () => {
  const { can } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [detail, setDetail] = useState<any | null>(null);

  const load = async () => {
    try {
      const [u, r] = await Promise.all([api.users.list(), api.rbac.roles()]);
      setRows(u);
      setRoles(r);
      setDetail((prev: any | null) => {
        if (!prev) return null;
        return u.find((row: any) => row.id === prev.id) ?? prev;
      });
    } catch (e: any) {
      await alertError('Users', e.message);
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

  const defaultRole = () =>
    roles.find((x) => x.code === 'viewer')?.code || roles[0]?.code || 'viewer';

  const resetForm = () => {
    setEditingId(null);
    setForm({
      ...emptyForm,
      role: defaultRole(),
      password: ''
    });
  };

  const closeForm = () => {
    setFormOpen(false);
    resetForm();
  };

  const openCreate = () => {
    setDetail(null);
    resetForm();
    setForm((f) => ({ ...f, password: '' }));
    setFormOpen(true);
  };

  const startEdit = (u: any) => {
    setDetail(null);
    setEditingId(u.id);
    setForm({
      username: u.username || '',
      full_name: u.full_name || '',
      role: u.role || defaultRole(),
      password: '',
      email: u.email || '',
      phone: u.phone || '',
      department: u.department || '',
      status: u.status || 'active'
    });
    setFormOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: Record<string, unknown> = {
      full_name: form.full_name.trim(),
      role: form.role,
      email: form.email.trim() || undefined,
      phone: form.phone.trim() || undefined,
      department: form.department.trim() || undefined,
      status: form.status
    };

    try {
      if (editingId) {
        if (form.password.trim()) payload.password = form.password.trim();
        await api.users.update(editingId, payload);
        await alertSuccess('User updated');
      } else {
        if (!form.password.trim()) {
          await alertError('Create failed', 'Password is required');
          return;
        }
        await api.users.create({
          ...payload,
          username: form.username.trim(),
          password: form.password
        });
        await alertSuccess('User created');
      }
      setFormOpen(false);
      resetForm();
      await load();
    } catch (err: any) {
      await alertError(editingId ? 'Update failed' : 'Create failed', err.message);
    }
  };

  const canWrite = can('users.create') || can('users.edit');

  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <div className="page-header-row" style={{ alignItems: 'center' }}>
        <p style={{ margin: 0, color: 'var(--ink-muted)', fontSize: '0.9rem' }}>
          Organisation users and login accounts.
        </p>
        {can('users.create') ? (
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            New user
          </button>
        ) : null}
      </div>

      <div className="card-surface" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Contact</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ color: 'var(--ink-muted)' }}>
                    No users yet.
                    {can('users.create') ? ' Use New user to add one.' : ''}
                  </td>
                </tr>
              ) : (
                rows.map((u) => (
                  <tr
                    key={u.id}
                    className="is-clickable"
                    onClick={() => setDetail(u)}
                  >
                    <td>
                      <div className="cell-stack">
                        <span className="cell-stack__primary">{u.full_name}</span>
                        <span className="cell-stack__secondary">{u.username}</span>
                      </div>
                    </td>
                    <td>
                      <div className="cell-stack">
                        <span className="cell-stack__primary">
                          {roles.find((r) => r.code === u.role)?.name || u.role}
                        </span>
                        <span className="cell-stack__secondary">{u.role}</span>
                      </div>
                    </td>
                    <td>
                      <div className="cell-stack">
                        <span className="cell-stack__primary">{u.email || '—'}</span>
                        <span className="cell-stack__secondary">
                          {u.department || u.phone || '—'}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span
                        className={`status-pill status-pill--${String(u.status || '').toLowerCase()}`}
                      >
                        {u.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {formOpen && canWrite ? (
        <div
          className="modal-backdrop modal-backdrop--trade"
          role="presentation"
          onClick={closeForm}
        >
          <div
            className="modal modal--compose"
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-form-title"
            onClick={(e) => e.stopPropagation()}
          >
            <form className="trade-form trade-form--modal" onSubmit={save}>
              <div className="trade-form__header">
                <div>
                  <h2 id="user-form-title" className="trade-form__title">
                    {editingId ? 'Edit user' : 'New user'}
                  </h2>
                  <p className="trade-form__subtitle">
                    {editingId
                      ? 'Update profile, role, status, or set a new password.'
                      : 'Create a login and assign a role.'}
                  </p>
                </div>
                <button type="button" className="btn btn-ghost" onClick={closeForm}>
                  Close
                </button>
              </div>

              <div className="trade-form__sections">
                <section className="trade-form__section">
                  <h3 className="trade-form__section-title">Identity</h3>
                  <div className="trade-form__grid trade-form__grid--2">
                    {!editingId ? (
                      <label className="field">
                        <span>Username</span>
                        <input
                          value={form.username}
                          autoComplete="off"
                          onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                          required
                        />
                      </label>
                    ) : (
                      <label className="field">
                        <span>Username</span>
                        <input value={form.username} disabled />
                      </label>
                    )}
                    <label className="field">
                      <span>Full name</span>
                      <input
                        value={form.full_name}
                        onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
                        required
                      />
                    </label>
                    <label className="field">
                      <span>Role</span>
                      <select
                        value={form.role}
                        onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                        required
                      >
                        {roles.map((r) => (
                          <option key={r.id} value={r.code}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    {editingId ? (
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
                    ) : null}
                  </div>
                </section>

                <section className="trade-form__section">
                  <h3 className="trade-form__section-title">Contact & access</h3>
                  <div className="trade-form__grid trade-form__grid--2">
                    <label className="field">
                      <span>Email</span>
                      <input
                        type="email"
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
                      <span>Department</span>
                      <input
                        value={form.department}
                        onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                      />
                    </label>
                    <label className="field">
                      <span>{editingId ? 'New password (optional)' : 'Password'}</span>
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={form.password}
                        onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                        required={!editingId}
                        placeholder={editingId ? 'Leave blank to keep current' : ''}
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
                  {editingId ? 'Save changes' : 'Create user'}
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
            aria-labelledby="user-detail-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="trade-modal__hero">
              <div className="trade-modal__top">
                <div className="trade-modal__meta">
                  <span
                    className={`status-pill status-pill--${String(detail.status || '').toLowerCase()}`}
                  >
                    {detail.status}
                  </span>
                  <span className="trade-modal__code">{detail.username}</span>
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
              <h2 id="user-detail-title" className="trade-modal__asset">
                {detail.full_name}
              </h2>
              <p className="trade-modal__story">
                {roles.find((r) => r.code === detail.role)?.name || detail.role}
                {detail.department ? ` · ${detail.department}` : ''}
              </p>
            </div>
            <div className="trade-modal__body">
              <dl className="trade-modal__rows">
                <div>
                  <dt>Role</dt>
                  <dd>{detail.role}</dd>
                </div>
                <div>
                  <dt>Email</dt>
                  <dd>{detail.email || '—'}</dd>
                </div>
                <div>
                  <dt>Phone</dt>
                  <dd>{detail.phone || '—'}</dd>
                </div>
                <div>
                  <dt>Department</dt>
                  <dd>{detail.department || '—'}</dd>
                </div>
              </dl>
            </div>
            <div className="modal__footer trade-modal__footer">
              {can('users.edit') ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => startEdit(detail)}
                >
                  Edit
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

type Props = { initialTab?: PageTab };

export const UsersPage: React.FC<Props> = ({ initialTab = 'users' }) => {
  const [tab, setTab] = useState<PageTab>(initialTab);
  const { can } = useAuth();

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const switchTab = (next: PageTab) => {
    setTab(next);
    setRouteInLocation(next === 'roles' ? ROUTES.ROLES : ROUTES.USERS);
  };

  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <div>
        <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
          Users & roles
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Manage organisation users and role permission matrices.
        </p>
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        <button
          type="button"
          className={`btn ${tab === 'users' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => switchTab('users')}
        >
          Users
        </button>
        {can('roles.view') ? (
          <button
            type="button"
            className={`btn ${tab === 'roles' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => switchTab('roles')}
          >
            Roles
          </button>
        ) : null}
      </div>

      {tab === 'users' ? <UsersPanel /> : <RolesPanel />}
    </div>
  );
};
