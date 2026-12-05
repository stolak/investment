import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import { alertError } from '../utils/alerts';

function fmt(n: unknown) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  return v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export const AccountingPage: React.FC = () => {
  const [journals, setJournals] = useState<any[]>([]);

  const load = async () => {
    try {
      setJournals(await api.journals.list());
    } catch (e: any) {
      await alertError('Journals', e.message);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div>
        <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
          Accounting
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Local journals posted from investment transactions (Phase 2).
        </p>
      </div>

      <div className="card-surface" style={{ padding: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Journals</h2>
          <button type="button" className="btn btn-ghost" onClick={() => void load()}>
            Refresh
          </button>
        </div>
        <div className="table-wrap">
          <table className="data-table">
          <thead>
            <tr>
              <th>Entry #</th>
              <th>Date</th>
              <th>Source</th>
              <th>Memo</th>
              <th>Status</th>
              <th>Lines</th>
            </tr>
          </thead>
          <tbody>
            {journals.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ color: 'var(--ink-muted)' }}>
                  No journals yet.
                </td>
              </tr>
            ) : (
              journals.map((je) => (
                <tr key={je.id}>
                  <td>{je.entry_number}</td>
                  <td>{je.transaction_date ? String(je.transaction_date).slice(0, 10) : '—'}</td>
                  <td>
                    <div className="cell-stack">
                      <span className="cell-stack__primary">{je.source_type || '—'}</span>
                      {je.source_id ? <span className="muted">{je.source_id}</span> : null}
                    </div>
                  </td>
                  <td>{je.memo || '—'}</td>
                  <td>
                    <span
                      className={`status-pill status-pill--${String(je.status || '').toLowerCase()}`}
                    >
                      {je.status}
                    </span>
                  </td>
                  <td>
                    {(je.lines || []).map((ln: any) => (
                      <div key={ln.id} style={{ fontSize: '0.8rem' }}>
                        {ln.account?.code} · Dr {fmt(ln.debit)} / Cr {fmt(ln.credit)}
                      </div>
                    ))}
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
