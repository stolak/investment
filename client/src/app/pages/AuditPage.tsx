import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { api } from '../utils/api';
import { alertError } from '../utils/alerts';

export const AuditPage: React.FC = () => {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api.audit.list();
        if (!cancelled) setRows(data);
      } catch (e: any) {
        if (!cancelled) await alertError('Audit', e.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <div>
        <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
          Audit Log
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Recent security and operational events for this organisation.
        </p>
      </div>

      <div className="card-surface" style={{ padding: loading ? '1rem' : 0, overflow: loading ? undefined : 'hidden' }}>
        {loading ? (
          <p style={{ color: 'var(--ink-muted)' }}>Loading…</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Module</th>
                <th>Action</th>
                <th>Summary</th>
                <th>User</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    {r.created_at
                      ? format(new Date(r.created_at), 'yyyy-MM-dd HH:mm')
                      : '—'}
                  </td>
                  <td>{r.module}</td>
                  <td>{r.action}</td>
                  <td>{r.summary || '—'}</td>
                  <td>{r.user_id || '—'}</td>
                </tr>
              ))}
              {!rows.length ? (
                <tr>
                  <td colSpan={5} style={{ color: 'var(--ink-muted)' }}>
                    No audit events yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
