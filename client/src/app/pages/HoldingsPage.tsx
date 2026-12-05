import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import { alertError } from '../utils/alerts';

function fmt(n: unknown, digits = 2) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  return v.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
}

export const HoldingsPage: React.FC = () => {
  const [rows, setRows] = useState<any[]>([]);
  const [portfolios, setPortfolios] = useState<any[]>([]);
  const [portfolioId, setPortfolioId] = useState('');

  const load = async () => {
    try {
      const [holdings, portfolioRows] = await Promise.all([
        api.holdings.list(portfolioId ? { portfolio_id: portfolioId } : undefined),
        api.portfolios.list()
      ]);
      setRows(holdings);
      setPortfolios(portfolioRows);
    } catch (e: any) {
      await alertError('Holdings', e.message);
    }
  };

  useEffect(() => {
    void load();
  }, [portfolioId]);

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div>
        <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
          Holdings
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Positions by portfolio and asset (updated when investment transactions are posted).
        </p>
      </div>

      <div className="card-surface" style={{ padding: '1rem', display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <label className="field" style={{ minWidth: 240, margin: 0 }}>
          <span>Filter by portfolio</span>
          <select value={portfolioId} onChange={(e) => setPortfolioId(e.target.value)}>
            <option value="">All portfolios</option>
            {portfolios.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.name}
              </option>
            ))}
          </select>
        </label>
        <div style={{ alignSelf: 'end' }}>
          <button type="button" className="btn btn-ghost" onClick={() => void load()}>
            Refresh
          </button>
        </div>
      </div>

      <div className="card-surface" style={{ padding: '1rem', overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Portfolio</th>
              <th>Asset</th>
              <th>Qty</th>
              <th>Avg cost</th>
              <th>Total cost</th>
              <th>CCY</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ color: 'var(--ink-muted)' }}>
                  No holdings yet. Post a buy transaction to open a position.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    {row.portfolio?.code || '—'}
                    <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                      {row.portfolio?.name}
                    </div>
                  </td>
                  <td>
                    {row.asset?.code || '—'}
                    <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                      {row.asset?.name}
                    </div>
                  </td>
                  <td>{fmt(row.quantity, 6)}</td>
                  <td>{fmt(row.average_cost, 6)}</td>
                  <td>{fmt(row.total_cost, 2)}</td>
                  <td>{row.currency || '—'}</td>
                  <td style={{ textTransform: 'capitalize' }}>{row.status}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
