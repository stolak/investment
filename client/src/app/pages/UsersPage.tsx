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
  password: 'password123',
  email: '',
  phone: '',
  department: ''
};

const UsersPanel: React.FC = () => {
  const { can } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);

  const load = async () => {
    try {
      const [u, r] = await Promise.all([api.users.list(), api.rbac.roles()]);
      setRows(u);
      setRoles(r);
      setForm((f) => ({
        ...f,
        role: f.role || r.find((x: any) => x.code === 'viewer')?.code || r[0]?.code || 'viewer'
      }));
    } catch (e: any) {
      await alertError('Users', e.message);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setForm({
      ...emptyForm,
      role: roles.find((x) => x.code === 'viewer')?.code || roles[0]?.code || 'viewer'
    });
  };

  const startEdit = (u: any) => {
    setEditingId(u.id);
    setForm({
      username: u.username || '',
      full_name: u.full_name || '',
      role: u.role || 'viewer',
      password: '',
      email: u.email || '',
      phone: u.phone || '',
      department: u.department || ''
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: Record<string, unknown> = {
      full_name: form.full_name.trim(),
      role: form.role,
      email: form.email.trim() || undefined,
      phone: form.phone.trim() || undefined,
      department: form.department.trim() || undefined
    };

    try {
      if (editingId) {
        if (form.password.trim()) payload.password = form.password.trim();
        await api.users.update(editingId, payload);
        await alertSuccess('User updated');
      } else {
        await api.users.create({
          ...payload,
          username: form.username.trim(),
          password: form.password
        });
        await alertSuccess('User created');
      }
      resetForm();
      await load();
    } catch (err: any) {
      await alertError(editingId ? 'Update failed' : 'Create failed', err.message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      {(can('users.create') || can('users.edit')) && (
        <form className="card-surface" style={{ padding: '1.25rem' }} onSubmit={save}>
          <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>
            {editingId ? 'Edit user' : 'Create user'}
          </h2>
          <div className="form-grid">
            {!editingId && (
              <label className="field">
                <span>Username</span>
                <input
                  value={form.username}
                  onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                  required
                />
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
              >
                {roles.map((r) => (
                  <option key={r.id} value={r.code}>
                    {r.name}
                  </option>
                ))}
              </select>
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
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                required={!editingId}
              />
            </label>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: '1rem' }}>
            <button type="submit" className="btn btn-primary">
              {editingId ? 'Save changes' : 'Create user'}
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
                <th>Name</th>
                <th>Username</th>
                <th>Role</th>
                <th>Email</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.id}>
                  <td>{u.full_name}</td>
                  <td>{u.username}</td>
                  <td>{u.role}</td>
                  <td>{u.email || '—'}</td>
                  <td>
                    <span
                      className={`status-pill status-pill--${String(u.status || '').toLowerCase()}`}
                    >
                      {u.status}
                    </span>
                  </td>
                <td>
                  {can('users.edit') ? (
                    <button type="button" className="btn btn-ghost" onClick={() => startEdit(u)}>
                      Edit
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
            {!rows.length ? (
              <tr>
                <td colSpan={6} style={{ color: 'var(--ink-muted)' }}>
                  No users yet.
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
