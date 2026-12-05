import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../utils/api';
import { alertError, alertSuccess } from '../utils/alerts';
import { useAuth } from '../context/AuthContext';

type Tab = 'permissions' | 'menus';

const emptyRoleForm = {
  name: '',
  code: '',
  description: '',
  clone_from_id: ''
};

function groupBy<T>(items: T[], keyFn: (item: T) => string) {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const key = keyFn(item) || 'Other';
    const list = map.get(key) || [];
    list.push(item);
    map.set(key, list);
  }
  return [...map.entries()];
}

function slugifyRoleCode(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
}

/** Role access editor — used as a tab panel under Users & roles. */
export const RolesPanel: React.FC = () => {
  const { can } = useAuth();
  const [roles, setRoles] = useState<any[]>([]);
  const [permissions, setPermissions] = useState<any[]>([]);
  const [menus, setMenus] = useState<any[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [permissionIds, setPermissionIds] = useState<string[]>([]);
  const [menuIds, setMenuIds] = useState<string[]>([]);
  const [tab, setTab] = useState<Tab>('permissions');
  const [query, setQuery] = useState('');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [roleForm, setRoleForm] = useState(emptyRoleForm);
  const [codeTouched, setCodeTouched] = useState(false);
  const [creating, setCreating] = useState(false);

  const selectedRole = roles.find((r) => r.id === selectedRoleId) || null;
  const isSystemAdminRole = selectedRole?.code === 'system_admin';

  const filteredPermissions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return permissions;
    return permissions.filter(
      (p) =>
        p.code?.toLowerCase().includes(q) ||
        p.name?.toLowerCase().includes(q) ||
        p.module?.toLowerCase().includes(q) ||
        p.action?.toLowerCase().includes(q)
    );
  }, [permissions, query]);

  const permissionGroups = useMemo(
    () => groupBy(filteredPermissions, (p) => String(p.module || 'other')),
    [filteredPermissions]
  );

  const menuGroups = useMemo(
    () => groupBy(menus, (m) => String(m.section || 'General')),
    [menus]
  );

  const selectRole = (
    role: any,
    confirmIfDirty = true,
    allPerms: any[] = permissions,
    allMenus: any[] = menus
  ) => {
    if (confirmIfDirty && dirty) {
      const ok = window.confirm('You have unsaved changes. Switch role anyway?');
      if (!ok) return;
    }
    setSelectedRoleId(role.id);
    if (role.code === 'system_admin') {
      // Always display full access; runtime auth also grants all codes for this role.
      setPermissionIds(allPerms.map((p) => p.id));
      setMenuIds(allMenus.map((m) => m.id));
    } else {
      setPermissionIds(
        (role.role_permissions || [])
          .map((rp: any) => String(rp.permission_id || rp.permission?.id || ''))
          .filter(Boolean)
      );
      setMenuIds(
        (role.role_menus || [])
          .map((rm: any) => String(rm.menu_id || rm.menu?.id || ''))
          .filter(Boolean)
      );
    }
    setDirty(false);
    setQuery('');
  };

  const load = async () => {
    setLoading(true);
    try {
      const [roleRows, permRows, menuRows] = await Promise.all([
        api.rbac.roles(),
        api.rbac.permissions(),
        api.rbac.menus()
      ]);
      setRoles(roleRows);
      setPermissions(permRows);
      setMenus(menuRows);
      if (!selectedRoleId && roleRows[0]) {
        selectRole(roleRows[0], false, permRows, menuRows);
      } else if (selectedRoleId) {
        const fresh = roleRows.find((r: any) => r.id === selectedRoleId);
        if (fresh) selectRole(fresh, false, permRows, menuRows);
      }
    } catch (e: any) {
      await alertError('Roles', e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!createOpen) return;
    document.body.classList.add('modal-open');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeCreate();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('modal-open');
      window.removeEventListener('keydown', onKey);
    };
  }, [createOpen]);

  const closeCreate = () => {
    setCreateOpen(false);
    setRoleForm(emptyRoleForm);
    setCodeTouched(false);
  };

  const openCreate = () => {
    setRoleForm(emptyRoleForm);
    setCodeTouched(false);
    setCreateOpen(true);
  };

  const createRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const created = await api.rbac.createRole({
        name: roleForm.name.trim(),
        code: roleForm.code.trim() || slugifyRoleCode(roleForm.name),
        description: roleForm.description.trim() || undefined,
        clone_from_id: roleForm.clone_from_id || undefined
      });
      await alertSuccess('Role created');
      closeCreate();
      const roleRows = await api.rbac.roles();
      setRoles(roleRows);
      const fresh = roleRows.find((r: any) => r.id === created.id) || created;
      selectRole(fresh, false);
    } catch (err: any) {
      await alertError('Create role failed', err.message);
    } finally {
      setCreating(false);
    }
  };

  const togglePermission = (id: string) => {
    if (isSystemAdminRole) return;
    setPermissionIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
    setDirty(true);
  };

  const toggleMenu = (id: string) => {
    if (isSystemAdminRole) return;
    setMenuIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
    setDirty(true);
  };

  const setModuleAll = (modulePerms: any[], on: boolean) => {
    if (isSystemAdminRole) return;
    const ids = modulePerms.map((p) => p.id);
    setPermissionIds((current) => {
      if (on) return [...new Set([...current, ...ids])];
      return current.filter((id) => !ids.includes(id));
    });
    setDirty(true);
  };

  const save = async () => {
    if (!selectedRoleId || isSystemAdminRole) return;
    setSaving(true);
    try {
      const updated = await api.rbac.updateRoleAccess(selectedRoleId, {
        permission_ids: permissionIds,
        menu_ids: menuIds
      });
      setRoles((rows) => rows.map((r) => (r.id === updated.id ? updated : r)));
      selectRole(updated, false);
      await alertSuccess('Role access saved');
    } catch (e: any) {
      await alertError('Save failed', e.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="card-surface roles-empty">Loading roles…</div>;
  }

  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <div className="page-header-row" style={{ alignItems: 'center' }}>
        <p style={{ margin: 0, color: 'var(--ink-muted)', fontSize: '0.9rem' }}>
          Select a role to edit permissions and menu access.
        </p>
        {can('roles.create') || can('roles.edit') ? (
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            New role
          </button>
        ) : null}
      </div>

      <div className="roles-layout">
      <aside className="card-surface roles-list" aria-label="Roles">
        {roles.map((role) => {
          const active = role.id === selectedRoleId;
          return (
            <button
              key={role.id}
              type="button"
              className={`roles-list__item${active ? ' is-active' : ''}`}
              onClick={() => selectRole(role)}
            >
              <div className="roles-list__name">{role.name}</div>
              <div className="roles-list__meta">
                <span>{role.code}</span>
                <span>{role.role_permissions?.length ?? 0} perms</span>
                <span>{role.role_menus?.length ?? 0} menus</span>
                {role.is_system ? <span>System</span> : null}
              </div>
            </button>
          );
        })}
      </aside>

      <section className="card-surface roles-editor">
        {!selectedRole ? (
          <div className="roles-empty">Select a role to manage access.</div>
        ) : (
          <>
            <div className="roles-editor__head">
              <div>
                <h2 className="display" style={{ margin: 0, fontSize: '1.7rem' }}>
                  {selectedRole.name}
                </h2>
                <p style={{ margin: '0.3rem 0 0', color: 'var(--ink-muted)', fontSize: '0.9rem' }}>
                  {selectedRole.code}
                  {selectedRole.is_system ? ' · system template' : ''}
                  {isSystemAdminRole ? ' · locked full access' : ''}
                  {selectedRole.description ? ` · ${selectedRole.description}` : ''}
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button
                  type="button"
                  className={`btn ${tab === 'permissions' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setTab('permissions')}
                >
                  Permissions
                </button>
                <button
                  type="button"
                  className={`btn ${tab === 'menus' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setTab('menus')}
                >
                  Menus
                </button>
                {!isSystemAdminRole ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!dirty || saving}
                    onClick={() => void save()}
                  >
                    {saving ? 'Saving…' : 'Save'}
                  </button>
                ) : null}
              </div>
            </div>

            {isSystemAdminRole ? (
              <div
                className="card-surface"
                style={{
                  padding: '0.85rem 1rem',
                  marginBottom: '1rem',
                  background: 'color-mix(in srgb, var(--brand-soft) 55%, #fff)',
                  border: '1px solid var(--line)'
                }}
              >
                <strong>System Admin is locked.</strong>
                <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)', fontSize: '0.9rem' }}>
                  This role always has every permission and menu. Access cannot be reduced or
                  edited.
                </p>
              </div>
            ) : null}

            {tab === 'permissions' ? (
              <div className="roles-matrix">
                <input
                  placeholder="Filter permissions…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  style={{ marginBottom: '1rem', width: '100%', maxWidth: 360 }}
                  disabled={isSystemAdminRole}
                />
                {permissionGroups.map(([module, perms]) => (
                  <div key={module} className="roles-module" style={{ marginBottom: '1rem' }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 8
                      }}
                    >
                      <strong style={{ textTransform: 'capitalize' }}>{module.replace(/_/g, ' ')}</strong>
                      {!isSystemAdminRole ? (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            onClick={() => setModuleAll(perms, true)}
                          >
                            All
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            onClick={() => setModuleAll(perms, false)}
                          >
                            None
                          </button>
                        </div>
                      ) : null}
                    </div>
                    <div className="roles-checks" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {perms.map((p) => (
                        <label
                          key={p.id}
                          style={{
                            display: 'inline-flex',
                            gap: 6,
                            alignItems: 'center',
                            padding: '0.35rem 0.55rem',
                            borderRadius: 8,
                            border: '1px solid var(--line)',
                            fontSize: '0.85rem',
                            opacity: isSystemAdminRole ? 0.75 : 1
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={
                              isSystemAdminRole ? true : permissionIds.includes(p.id)
                            }
                            disabled={isSystemAdminRole}
                            onChange={() => togglePermission(p.id)}
                          />
                          {p.action}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div>
                {menuGroups.map(([section, items]) => (
                  <div key={section} style={{ marginBottom: '1rem' }}>
                    <strong>{section}</strong>
                    <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
                      {items.map((m) => (
                        <label key={m.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <input
                            type="checkbox"
                            checked={isSystemAdminRole ? true : menuIds.includes(m.id)}
                            disabled={isSystemAdminRole}
                            onChange={() => toggleMenu(m.id)}
                          />
                          {m.name}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </section>
      </div>

      {createOpen ? (
        <div
          className="modal-backdrop modal-backdrop--trade"
          role="presentation"
          onClick={closeCreate}
        >
          <div
            className="modal modal--compose"
            role="dialog"
            aria-modal="true"
            aria-labelledby="role-form-title"
            onClick={(e) => e.stopPropagation()}
          >
            <form className="trade-form trade-form--modal" onSubmit={createRole}>
              <div className="trade-form__header">
                <div>
                  <h2 id="role-form-title" className="trade-form__title">
                    New role
                  </h2>
                  <p className="trade-form__subtitle">
                    Create an organisation role, optionally copying access from an existing one.
                  </p>
                </div>
                <button type="button" className="btn btn-ghost" onClick={closeCreate}>
                  Close
                </button>
              </div>

              <div className="trade-form__sections">
                <section className="trade-form__section">
                  <h3 className="trade-form__section-title">Details</h3>
                  <div className="trade-form__grid trade-form__grid--2">
                    <label className="field">
                      <span>Name</span>
                      <input
                        value={roleForm.name}
                        onChange={(e) => {
                          const name = e.target.value;
                          setRoleForm((f) => ({
                            ...f,
                            name,
                            code: codeTouched ? f.code : slugifyRoleCode(name)
                          }));
                        }}
                        required
                      />
                    </label>
                    <label className="field">
                      <span>Code</span>
                      <input
                        value={roleForm.code}
                        onChange={(e) => {
                          setCodeTouched(true);
                          setRoleForm((f) => ({
                            ...f,
                            code: slugifyRoleCode(e.target.value)
                          }));
                        }}
                        required
                      />
                    </label>
                    <label className="field" style={{ gridColumn: '1 / -1' }}>
                      <span>Description</span>
                      <input
                        value={roleForm.description}
                        placeholder="Optional"
                        onChange={(e) =>
                          setRoleForm((f) => ({ ...f, description: e.target.value }))
                        }
                      />
                    </label>
                    <label className="field" style={{ gridColumn: '1 / -1' }}>
                      <span>Copy access from</span>
                      <select
                        value={roleForm.clone_from_id}
                        onChange={(e) =>
                          setRoleForm((f) => ({ ...f, clone_from_id: e.target.value }))
                        }
                      >
                        <option value="">None — start empty</option>
                        {roles.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name} ({r.code})
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </section>
              </div>

              <div className="trade-form__footer">
                <button type="button" className="btn btn-ghost" onClick={closeCreate}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={creating}>
                  {creating ? 'Creating…' : 'Create role'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
};

/** Standalone page wrapper (hash route #/roles). */
export const RolesPage: React.FC = () => {
  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <div>
        <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
          Roles & Permissions
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Configure module actions and menu visibility per role.
        </p>
      </div>
      <RolesPanel />
    </div>
  );
};
