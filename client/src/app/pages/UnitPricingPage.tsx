import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import { alertError } from '../utils/alerts';

function fmt(n: unknown, digits = 6) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  return v.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
}

export const UnitPricingPage: React.FC = () => {
  const [rows, setRows] = useState<any[]>([]);
  const [funds, setFunds] = useState<any[]>([]);
  const [fundId, setFundId] = useState('');

  const load = async () => {
    try {
      const [prices, fnd] = await Promise.all([
        api.unitPrices.list(fundId ? { fund_id: fundId } : undefined),
        api.funds.list()
      ]);
      setRows(prices);
      setFunds(fnd);
    } catch (e: any) {
      await alertError('Unit pricing', e.message);
    }
  };

  useEffect(() => {
    void load();
  }, [fundId]);

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div>
        <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
          Unit Pricing
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          History of published NAV per unit. Subscription dealing still uses a manual unit_price
          unless the client wires <code>GET /funds/:id/unit-price</code>.
        </p>
      </div>

      <div className="card-surface" style={{ padding: '1rem', display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <label className="field" style={{ minWidth: 240, margin: 0 }}>
          <span>Filter by fund</span>
          <select value={fundId} onChange={(e) => setFundId(e.target.value)}>
            <option value="">All funds</option>
            {funds.map((f) => (
              <option key={f.id} value={f.id}>
                {f.code} — {f.name}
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

      <div className="card-surface" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Fund</th>
                <th>As of</th>
                <th className="num">Price</th>
                <th>Source</th>
                <th>NAV record</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ color: 'var(--ink-muted)' }}>
                    No unit prices yet. Publish an approved NAV to create history.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <div className="cell-stack">
                        <span className="cell-stack__primary">{row.fund?.code || '—'}</span>
                        <span className="muted">{row.fund?.name}</span>
                      </div>
                    </td>
                    <td>{String(row.as_of_date || '').slice(0, 10)}</td>
                    <td className="num">{fmt(row.price)}</td>
                    <td>{row.source}</td>
                    <td>{row.nav_record?.code || '—'}</td>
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
