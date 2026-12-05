import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import { alertError, alertSuccess } from '../utils/alerts';
import { useAuth } from '../context/AuthContext';

function fmt(n: unknown, digits = 2) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  return v.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
}

export const ValuationsPage: React.FC = () => {
  const { can } = useAuth();
  const [prices, setPrices] = useState<any[]>([]);
  const [runs, setRuns] = useState<any[]>([]);
  const [selected, setSelected] = useState<any | null>(null);
  const [assets, setAssets] = useState<any[]>([]);
  const [portfolios, setPortfolios] = useState<any[]>([]);
  const [priceForm, setPriceForm] = useState({
    asset_id: '',
    as_of_date: new Date().toISOString().slice(0, 10),
    price: '',
    currency: 'NGN',
    notes: ''
  });
  const [runForm, setRunForm] = useState({
    portfolio_id: '',
    as_of_date: new Date().toISOString().slice(0, 10)
  });
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const [mp, vals, ast, prt] = await Promise.all([
        api.marketPrices.list(),
        api.valuations.list(),
        api.assets.list(),
        api.portfolios.list()
      ]);
      setPrices(mp);
      setRuns(vals);
      setAssets(ast);
      setPortfolios(prt);
    } catch (e: any) {
      await alertError('Valuations', e.message);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const savePrice = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.marketPrices.upsert({
        asset_id: priceForm.asset_id,
        as_of_date: priceForm.as_of_date,
        price: priceForm.price,
        currency: priceForm.currency || 'NGN',
        notes: priceForm.notes.trim() || undefined
      });
      await alertSuccess('Market price saved');
      setPriceForm((f) => ({ ...f, price: '', notes: '' }));
      await load();
    } catch (err: any) {
      await alertError('Price failed', err.message);
    } finally {
      setBusy(false);
    }
  };

  const runValuation = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const run = await api.valuations.create({
        portfolio_id: runForm.portfolio_id,
        as_of_date: runForm.as_of_date
      });
      await alertSuccess(`Valuation ${run.code} completed`);
      setSelected(run);
      await load();
    } catch (err: any) {
      await alertError('Valuation failed', err.message);
    } finally {
      setBusy(false);
    }
  };

  const openRun = async (id: string) => {
    try {
      setSelected(await api.valuations.get(id));
    } catch (err: any) {
      await alertError('Load failed', err.message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div>
        <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
          Market Valuation
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Enter market prices and run portfolio valuations (latest price on or before as-of date).
        </p>
      </div>

      {can('valuations.create') && (
        <form className="card-surface" style={{ padding: '1.25rem' }} onSubmit={savePrice}>
          <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>Market price</h2>
          <div className="form-grid">
            <label className="field">
              <span>Asset</span>
              <select
                value={priceForm.asset_id}
                onChange={(e) => setPriceForm((f) => ({ ...f, asset_id: e.target.value }))}
                required
              >
                <option value="">Select…</option>
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>As of</span>
              <input
                type="date"
                value={priceForm.as_of_date}
                onChange={(e) => setPriceForm((f) => ({ ...f, as_of_date: e.target.value }))}
                required
              />
            </label>
            <label className="field">
              <span>Price</span>
              <input
                value={priceForm.price}
                onChange={(e) => setPriceForm((f) => ({ ...f, price: e.target.value }))}
                required
              />
            </label>
            <label className="field">
              <span>Currency</span>
              <input
                value={priceForm.currency}
                onChange={(e) => setPriceForm((f) => ({ ...f, currency: e.target.value }))}
              />
            </label>
            <label className="field" style={{ gridColumn: '1 / -1' }}>
              <span>Notes</span>
              <input
                value={priceForm.notes}
                onChange={(e) => setPriceForm((f) => ({ ...f, notes: e.target.value }))}
              />
            </label>
          </div>
          <div style={{ marginTop: '1rem' }}>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              Save price
            </button>
          </div>
        </form>
      )}

      <div className="card-surface" style={{ padding: '1rem' }}>
        <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Recent prices</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Asset</th>
                <th>As of</th>
                <th className="num">Price</th>
                <th>CCY</th>
                <th>Source</th>
              </tr>
            </thead>
            <tbody>
              {prices.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ color: 'var(--ink-muted)' }}>
                    No market prices yet.
                  </td>
                </tr>
              ) : (
                prices.slice(0, 20).map((row) => (
                  <tr key={row.id}>
                    <td>
                      <div className="cell-stack">
                        <span className="cell-stack__primary">{row.asset?.code || '—'}</span>
                        <span className="muted">{row.asset?.name}</span>
                      </div>
                    </td>
                    <td>{String(row.as_of_date || '').slice(0, 10)}</td>
                    <td className="num">{fmt(row.price, 6)}</td>
                    <td>{row.currency}</td>
                    <td>{row.source}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {can('valuations.create') && (
        <form className="card-surface" style={{ padding: '1.25rem' }} onSubmit={runValuation}>
          <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>Run portfolio valuation</h2>
          <div className="form-grid">
            <label className="field">
              <span>Portfolio</span>
              <select
                value={runForm.portfolio_id}
                onChange={(e) => setRunForm((f) => ({ ...f, portfolio_id: e.target.value }))}
                required
              >
                <option value="">Select…</option>
                {portfolios.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                    {p.fund ? ` (${p.fund.code})` : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>As of</span>
              <input
                type="date"
                value={runForm.as_of_date}
                onChange={(e) => setRunForm((f) => ({ ...f, as_of_date: e.target.value }))}
                required
              />
            </label>
          </div>
          <div style={{ marginTop: '1rem' }}>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              Run valuation
            </button>
          </div>
        </form>
      )}

      <div className="card-surface" style={{ padding: '1rem' }}>
        <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Valuation runs</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Portfolio</th>
                <th>As of</th>
                <th className="num">Market value</th>
                <th className="num">Unrealised</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {runs.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ color: 'var(--ink-muted)' }}>
                    No valuation runs yet.
                  </td>
                </tr>
              ) : (
                runs.map((row) => (
                  <tr key={row.id}>
                    <td>{row.code}</td>
                    <td>{row.portfolio?.code || '—'}</td>
                    <td>{String(row.as_of_date || '').slice(0, 10)}</td>
                    <td className="num">{fmt(row.total_market_value)}</td>
                    <td className="num">{fmt(row.unrealised_gain_loss)}</td>
                    <td>
                      <span
                        className={`status-pill status-pill--${String(row.status || '').toLowerCase()}`}
                      >
                        {row.status}
                      </span>
                    </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => void openRun(row.id)}
                    >
                      Lines
                    </button>
                  </td>
                </tr>
              ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selected && (
        <div className="card-surface" style={{ padding: '1rem' }}>
          <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>
            {selected.code} — totals: MV {fmt(selected.total_market_value)} · Cost{' '}
            {fmt(selected.total_cost)} · UGL {fmt(selected.unrealised_gain_loss)}
          </h2>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Asset</th>
                  <th className="num">Qty</th>
                  <th className="num">Avg cost</th>
                  <th className="num">Mkt price</th>
                  <th className="num">Market value</th>
                  <th className="num">UGL</th>
                </tr>
              </thead>
              <tbody>
                {(selected.lines || []).map((line: any) => (
                  <tr key={line.id}>
                    <td>{line.asset?.code || '—'}</td>
                    <td className="num">{fmt(line.quantity, 6)}</td>
                    <td className="num">{fmt(line.average_cost, 6)}</td>
                    <td className="num">{fmt(line.market_price, 6)}</td>
                    <td className="num">{fmt(line.market_value)}</td>
                    <td className="num">{fmt(line.unrealised_gain_loss)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
