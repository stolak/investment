import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../utils/api';
import { alertError, alertSuccess } from '../utils/alerts';
import { useAuth } from '../context/AuthContext';

function StatusBadge({ value }: { value: string }) {
  const s = String(value || 'disconnected').toLowerCase();
  return (
    <span className={`status-pill status-pill--${s}`}>
      {String(value || 'disconnected').replace(/_/g, ' ')}
    </span>
  );
}

export const IntegrationsPage: React.FC = () => {
  const { can } = useAuth();
  const [connection, setConnection] = useState<any>(null);
  const [form, setForm] = useState({
    base_url: '',
    username: '',
    password: '',
    branch_id_remote: ''
  });
  const [keys, setKeys] = useState<string[]>([]);
  const [mappings, setMappings] = useState<any[]>([]);
  const [remoteAccounts, setRemoteAccounts] = useState<any[]>([]);
  const [mapDraft, setMapDraft] = useState<Record<string, string>>({});
  const [syncRecords, setSyncRecords] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);

  const mappingByKey = useMemo(() => {
    const m = new Map<string, any>();
    for (const row of mappings) m.set(row.setting_key, row);
    return m;
  }, [mappings]);

  const load = async () => {
    try {
      const [conn, mapRes, syncs] = await Promise.all([
        api.integrations.getConnection(),
        api.integrations.listMappings(),
        api.integrations.listSyncRecords({ limit: 50 })
      ]);
      setConnection(conn);
      setForm({
        base_url: conn.base_url || '',
        username: conn.username || '',
        password: '',
        branch_id_remote: conn.branch_id_remote || ''
      });
      setKeys(mapRes.keys || []);
      setMappings(mapRes.mappings || []);
      const draft: Record<string, string> = {};
      for (const row of mapRes.mappings || []) {
        draft[row.setting_key] = row.remote_account_id;
      }
      setMapDraft(draft);
      setSyncRecords(syncs);

      try {
        const accounts = await api.integrations.remoteAccounts();
        setRemoteAccounts(accounts);
      } catch {
        setRemoteAccounts([]);
      }
    } catch (e: any) {
      await alertError('Integrations', e.message);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const saveConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!can('integrations.edit')) return;
    setBusy(true);
    try {
      const body: Record<string, unknown> = {
        base_url: form.base_url.trim(),
        username: form.username.trim(),
        branch_id_remote: form.branch_id_remote.trim() || null
      };
      if (form.password.trim()) body.password = form.password.trim();
      const updated = await api.integrations.upsertConnection(body);
      setConnection(updated);
      setForm((f) => ({ ...f, password: '' }));
      await alertSuccess('Connection saved');
    } catch (err: any) {
      await alertError('Save failed', err.message);
    } finally {
      setBusy(false);
    }
  };

  const testConnection = async () => {
    if (!can('integrations.edit') && !can('integrations.sync')) return;
    setBusy(true);
    try {
      const updated = await api.integrations.testConnection();
      setConnection(updated);
      if (updated.status === 'connected') {
        await alertSuccess('Connection test succeeded');
        const accounts = await api.integrations.remoteAccounts();
        setRemoteAccounts(accounts);
      } else {
        await alertError('Connection test failed', updated.last_error || 'Unknown error');
      }
    } catch (err: any) {
      await alertError('Test failed', err.message);
    } finally {
      setBusy(false);
    }
  };

  const saveMapping = async (settingKey: string) => {
    if (!can('integrations.edit')) return;
    const remoteId = mapDraft[settingKey];
    if (!remoteId) {
      await alertError('Mapping', 'Select a remote account');
      return;
    }
    const remote = remoteAccounts.find((a) => a.id === remoteId);
    setBusy(true);
    try {
      await api.integrations.upsertMapping({
        setting_key: settingKey,
        remote_account_id: remoteId,
        remote_account_code: remote?.code,
        remote_account_name: remote?.name
      });
      await alertSuccess(`Mapped ${settingKey}`);
      await load();
    } catch (err: any) {
      await alertError('Mapping failed', err.message);
    } finally {
      setBusy(false);
    }
  };

  const mapAllMock = async () => {
    if (!can('integrations.edit')) return;
    setBusy(true);
    try {
      let accounts = remoteAccounts;
      if (!accounts.length) {
        accounts = await api.integrations.remoteAccounts();
        setRemoteAccounts(accounts);
      }
      const keyToCode: Record<string, string> = {
        investment_asset: '1100',
        cash_settlement: '1200',
        realised_gain: '4100',
        realised_loss: '5100',
        investor_liability: '2100',
        capital_contribution: '3200',
        distribution_expense: '5200',
        fee_income: '4200'
      };
      for (const key of keys) {
        const prefer =
          accounts.find((a) => a.code === keyToCode[key]) || accounts[0];
        if (!prefer) continue;
        await api.integrations.upsertMapping({
          setting_key: key,
          remote_account_id: prefer.id,
          remote_account_code: prefer.code,
          remote_account_name: prefer.name
        });
      }
      await alertSuccess('All default keys mapped');
      await load();
    } catch (err: any) {
      await alertError('Bulk map failed', err.message);
    } finally {
      setBusy(false);
    }
  };

  const runSyncPending = async () => {
    if (!can('integrations.sync')) return;
    setBusy(true);
    try {
      const res = await api.integrations.syncPending(20);
      await alertSuccess(`Processed ${res.processed} sync record(s)`);
      await load();
    } catch (err: any) {
      await alertError('Sync pending failed', err.message);
    } finally {
      setBusy(false);
    }
  };

  const retry = async (id: string) => {
    if (!can('integrations.sync')) return;
    setBusy(true);
    try {
      await api.integrations.retrySync(id);
      await load();
    } catch (err: any) {
      await alertError('Retry failed', err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div className="card-surface" style={{ padding: '1rem 1.1rem' }}>
        <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>External adapters</h2>
        <p style={{ margin: 0, color: 'var(--ink-muted)', fontSize: '0.9rem' }}>
          Market data / Custodian adapters — not configured. Price feeds and custody position
          sync remain stubs; use manual market prices and IMS holdings until adapters are wired.
        </p>
      </div>

      <div>
        <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
          Integrations
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Push posted IMS journals to TradeStratix. Mode:{' '}
          <strong>{connection?.integration_mode || '—'}</strong>
        </p>
      </div>

      <div className="card-surface" style={{ padding: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontSize: '1.1rem' }}>TradeStratix connection</h2>
          {connection ? <StatusBadge value={connection.status || 'disconnected'} /> : null}
        </div>
        <form
          onSubmit={saveConnection}
          style={{ display: 'grid', gap: 12, maxWidth: 560 }}
        >
          <label style={{ display: 'grid', gap: 4 }}>
            <span style={{ fontSize: '0.85rem' }}>Base URL</span>
            <input
              className="input"
              value={form.base_url}
              onChange={(e) => setForm((f) => ({ ...f, base_url: e.target.value }))}
              placeholder="http://localhost:5009/api/v1"
              required
            />
          </label>
          <label style={{ display: 'grid', gap: 4 }}>
            <span style={{ fontSize: '0.85rem' }}>Username</span>
            <input
              className="input"
              value={form.username}
              onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
              autoComplete="off"
            />
          </label>
          <label style={{ display: 'grid', gap: 4 }}>
            <span style={{ fontSize: '0.85rem' }}>
              Password
              {connection?.password_set ? ' (leave blank to keep current)' : ''}
            </span>
            <input
              className="input"
              type="password"
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              autoComplete="new-password"
            />
          </label>
          <label style={{ display: 'grid', gap: 4 }}>
            <span style={{ fontSize: '0.85rem' }}>Branch ID (optional X-Branch-Id)</span>
            <input
              className="input"
              value={form.branch_id_remote}
              onChange={(e) => setForm((f) => ({ ...f, branch_id_remote: e.target.value }))}
            />
          </label>
          {connection?.last_error ? (
            <div style={{ color: '#b91c1c', fontSize: '0.85rem' }}>{connection.last_error}</div>
          ) : null}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {can('integrations.edit') ? (
              <button type="submit" className="btn btn-primary" disabled={busy}>
                Save connection
              </button>
            ) : null}
            {can('integrations.edit') || can('integrations.sync') ? (
              <button
                type="button"
                className="btn btn-ghost"
                disabled={busy}
                onClick={() => void testConnection()}
              >
                Test connection
              </button>
            ) : null}
          </div>
        </form>
      </div>

      <div className="card-surface" style={{ padding: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Account mapping</h2>
          <div style={{ display: 'flex', gap: 8 }}>
            {can('integrations.edit') ? (
              <button
                type="button"
                className="btn btn-ghost"
                disabled={busy}
                onClick={() => void mapAllMock()}
              >
                Map all keys
              </button>
            ) : null}
            <button type="button" className="btn btn-ghost" onClick={() => void load()}>
              Refresh
            </button>
          </div>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>IMS key</th>
                <th>Remote account</th>
                <th>Mapped</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {keys.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ color: 'var(--ink-muted)' }}>
                    No default account keys.
                  </td>
                </tr>
              ) : (
                keys.map((key) => {
                  const existing = mappingByKey.get(key);
                  return (
                    <tr key={key}>
                      <td>
                        <code>{key}</code>
                      </td>
                      <td>
                        <select
                          className="input"
                          value={mapDraft[key] || ''}
                          onChange={(e) =>
                            setMapDraft((d) => ({ ...d, [key]: e.target.value }))
                          }
                          disabled={!can('integrations.edit')}
                        >
                          <option value="">Select…</option>
                          {remoteAccounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.code} — {a.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="muted">
                        {existing
                          ? `${existing.remote_account_code || existing.remote_account_id}`
                          : '—'}
                      </td>
                      <td>
                        {can('integrations.edit') ? (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            disabled={busy}
                            onClick={() => void saveMapping(key)}
                          >
                            Save
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card-surface" style={{ padding: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Sync log</h2>
          <div style={{ display: 'flex', gap: 8 }}>
            {can('integrations.sync') ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => void runSyncPending()}
              >
                Sync pending
              </button>
            ) : null}
            <button type="button" className="btn btn-ghost" onClick={() => void load()}>
              Refresh
            </button>
          </div>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Created</th>
                <th>Source</th>
                <th>Idempotency</th>
                <th>Status</th>
                <th>Remote</th>
                <th className="num">Attempts</th>
                <th>Error</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {syncRecords.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ color: 'var(--ink-muted)' }}>
                    No sync records yet. Post a journal (e.g. investment transaction) after mapping.
                  </td>
                </tr>
              ) : (
                syncRecords.map((row) => (
                  <tr key={row.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {row.created_at ? String(row.created_at).slice(0, 19).replace('T', ' ') : '—'}
                    </td>
                    <td>
                      <div className="cell-stack">
                        <span className="cell-stack__primary">{row.source_type}</span>
                        <span className="muted">{row.source_id}</span>
                      </div>
                    </td>
                    <td style={{ fontSize: '0.8rem' }}>{row.idempotency_key}</td>
                    <td>
                      <StatusBadge value={row.status} />
                    </td>
                    <td style={{ fontSize: '0.85rem' }}>
                      {row.remote_entry_number || row.remote_journal_id || '—'}
                    </td>
                    <td className="num">{row.attempt_count}</td>
                  <td style={{ fontSize: '0.8rem', color: '#b91c1c', maxWidth: 220 }}>
                    {row.last_error || '—'}
                  </td>
                  <td>
                    {can('integrations.sync') && row.status !== 'synced' ? (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        disabled={busy}
                        onClick={() => void retry(row.id)}
                      >
                        Retry
                      </button>
                    ) : null}
                  </td>
                </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
