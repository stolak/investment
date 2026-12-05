import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../utils/api';
import { alertError, alertSuccess } from '../utils/alerts';

type Tab = 'permissions' | 'menus';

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

/** Role access editor — used as a tab panel under Users & roles. */
export const RolesPanel: React.FC = () => {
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

  const selectedRole = roles.find((r) => r.id === selectedRoleId) || null;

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

  const selectRole = (role: any, confirmIfDirty = true) => {
    if (confirmIfDirty && dirty) {
      const ok = window.confirm('You have unsaved changes. Switch role anyway?');
      if (!ok) return;
    }
    setSelectedRoleId(role.id);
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
        selectRole(roleRows[0], false);
      } else if (selectedRoleId) {
        const fresh = roleRows.find((r: any) => r.id === selectedRoleId);
        if (fresh) selectRole(fresh, false);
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

  const togglePermission = (id: string) => {
    setPermissionIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
    setDirty(true);
  };

  const toggleMenu = (id: string) => {
    setMenuIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
    setDirty(true);
  };

  const setModuleAll = (modulePerms: any[], on: boolean) => {
    const ids = modulePerms.map((p) => p.id);
    setPermissionIds((current) => {
      if (on) return [...new Set([...current, ...ids])];
      return current.filter((id) => !ids.includes(id));
    });
    setDirty(true);
  };

  const save = async () => {
    if (!selectedRoleId) return;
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
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!dirty || saving}
                  onClick={() => void save()}
                >
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </div>

            {tab === 'permissions' ? (
              <div className="roles-matrix">
                <input
                  placeholder="Filter permissions…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  style={{ marginBottom: '1rem', width: '100%', maxWidth: 360 }}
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
                            fontSize: '0.85rem'
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={permissionIds.includes(p.id)}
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
                            checked={menuIds.includes(m.id)}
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
