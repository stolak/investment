import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../utils/api';
import { alertError, alertSuccess } from '../utils/alerts';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../utils/env';
import { storage } from '../utils/storage';

type ReportType =
  | 'portfolio-holdings'
  | 'fund-summary'
  | 'investor-statement'
  | 'audit';

const REPORT_OPTIONS: { value: ReportType; label: string }[] = [
  { value: 'portfolio-holdings', label: 'Portfolio holdings' },
  { value: 'fund-summary', label: 'Fund summary' },
  { value: 'investor-statement', label: 'Investor statement' },
  { value: 'audit', label: 'Audit log' }
];

function fmt(n: unknown) {
  if (n == null || n === '') return '—';
  if (typeof n === 'number') {
    return new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 }).format(n);
  }
  return String(n);
}

const NUMERIC_REPORT_HEADERS = new Set([
  'quantity',
  'average_cost',
  'total_cost',
  'outstanding_units',
  'unit_holder_count',
  'net_asset_value',
  'nav_per_unit',
  'units_delta',
  'amount_delta',
  'balance_units_after'
]);

function reportThClass(header: string) {
  return NUMERIC_REPORT_HEADERS.has(header) ? 'num' : undefined;
}

function reportCell(header: string, raw: unknown) {
  if (header === 'status' && raw != null && raw !== '') {
    const s = String(raw).toLowerCase();
    return <span className={`status-pill status-pill--${s}`}>{String(raw)}</span>;
  }
  return fmt(raw);
}

export const ReportsPage: React.FC = () => {
  const { can } = useAuth();
  const [type, setType] = useState<ReportType>('portfolio-holdings');
  const [portfolios, setPortfolios] = useState<any[]>([]);
  const [funds, setFunds] = useState<any[]>([]);
  const [investors, setInvestors] = useState<any[]>([]);
  const [portfolioId, setPortfolioId] = useState('');
  const [fundId, setFundId] = useState('');
  const [investorId, setInvestorId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [module, setModule] = useState('');
  const [preview, setPreview] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const [p, f, inv] = await Promise.all([
          api.portfolios.list({ status: 'active' }),
          api.funds.list({ status: 'active' }),
          api.investors.list({ status: 'active' })
        ]);
        setPortfolios(p);
        setFunds(f);
        setInvestors(inv);
        if (p[0]) setPortfolioId(p[0].id);
        if (f[0]) setFundId(f[0].id);
        if (inv[0]) setInvestorId(inv[0].id);
      } catch (err) {
        alertError((err as Error).message);
      }
    })();
  }, []);

  const table = useMemo((): { headers: string[]; rows: Record<string, unknown>[] } => {
    if (!preview) return { headers: [], rows: [] };

    if (type === 'portfolio-holdings') {
      const headers = [
        'asset_code',
        'asset_name',
        'asset_class',
        'quantity',
        'average_cost',
        'total_cost',
        'currency',
        'status'
      ];
      return { headers, rows: (preview.holdings || []) as Record<string, unknown>[] };
    }
    if (type === 'fund-summary') {
      return {
        headers: [
          'fund_code',
          'fund_name',
          'outstanding_units',
          'unit_holder_count',
          'nav_as_of',
          'net_asset_value',
          'nav_per_unit'
        ],
        rows: [
          {
            fund_code: preview.fund?.code,
            fund_name: preview.fund?.name,
            outstanding_units: preview.outstanding_units,
            unit_holder_count: preview.unit_holder_count,
            nav_as_of: preview.latest_nav?.as_of,
            net_asset_value: preview.latest_nav?.net_asset_value,
            nav_per_unit: preview.latest_nav?.nav_per_unit
          } as Record<string, unknown>
        ]
      };
    }
    if (type === 'investor-statement') {
      const headers = [
        'entry_date',
        'entry_type',
        'source_type',
        'units_delta',
        'amount_delta',
        'balance_units_after',
        'memo'
      ];
      return {
        headers,
        rows: ((preview.ledger_entries || []) as any[]).map(
          (e) =>
            ({
              entry_date: e.entry_date ? String(e.entry_date).slice(0, 10) : '',
              entry_type: e.entry_type,
              source_type: e.source_type,
              units_delta: e.units_delta,
              amount_delta: e.amount_delta,
              balance_units_after: e.balance_units_after,
              memo: e.memo
            }) as Record<string, unknown>
        )
      };
    }
    // audit
    return {
      headers: ['created_at', 'module', 'action', 'entity_type', 'summary'],
      rows: ((preview.rows || []) as any[]).map(
        (r) =>
          ({
            created_at: r.created_at ? String(r.created_at).slice(0, 19).replace('T', ' ') : '',
            module: r.module,
            action: r.action,
            entity_type: r.entity_type,
            summary: r.summary
          }) as Record<string, unknown>
      )
    };
  }, [preview, type]);

  const runPreview = async () => {
    setBusy(true);
    try {
      let data: any;
      if (type === 'portfolio-holdings') {
        if (!portfolioId) throw new Error('Select a portfolio');
        data = await api.reports.portfolioHoldings(portfolioId);
      } else if (type === 'fund-summary') {
        if (!fundId) throw new Error('Select a fund');
        data = await api.reports.fundSummary(fundId);
      } else if (type === 'investor-statement') {
        if (!investorId) throw new Error('Select an investor');
        data = await api.reports.investorStatement({
          investor_id: investorId,
          from: from || undefined,
          to: to || undefined
        });
      } else {
        data = await api.reports.audit({
          from: from || undefined,
          to: to || undefined,
          module: module || undefined
        });
      }
      setPreview(data);
    } catch (err) {
      alertError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const downloadCsv = async () => {
    if (!can('reports.export')) {
      alertError('You do not have permission to export reports.');
      return;
    }
    setBusy(true);
    try {
      const qs = new URLSearchParams({ type });
      if (type === 'portfolio-holdings') qs.set('portfolio_id', portfolioId);
      if (type === 'fund-summary') qs.set('fund_id', fundId);
      if (type === 'investor-statement') {
        qs.set('investor_id', investorId);
        if (from) qs.set('from', from);
        if (to) qs.set('to', to);
      }
      if (type === 'audit') {
        if (from) qs.set('from', from);
        if (to) qs.set('to', to);
        if (module) qs.set('module', module);
      }

      const token = storage.getToken();
      const res = await fetch(`${API_URL}/reports/export.csv?${qs.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Export failed (${res.status})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${type}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      alertSuccess('CSV downloaded');
    } catch (err) {
      alertError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }} className="print-friendly">
      <div>
        <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
          Reports
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Preview tables and download CSV. PDF library deferred — use browser print on this
          preview for print-friendly output. Regulatory templates deferred.
        </p>
      </div>

      <div className="card-surface" style={{ padding: '1.1rem', display: 'grid', gap: '0.85rem' }}>
        <div
          style={{
            display: 'grid',
            gap: '0.75rem',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))'
          }}
        >
          <label style={{ display: 'grid', gap: 4 }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>Report type</span>
            <select
              value={type}
              onChange={(e) => {
                setType(e.target.value as ReportType);
                setPreview(null);
              }}
            >
              {REPORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>

          {type === 'portfolio-holdings' ? (
            <label style={{ display: 'grid', gap: 4 }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>Portfolio</span>
              <select value={portfolioId} onChange={(e) => setPortfolioId(e.target.value)}>
                {portfolios.length === 0 ? (
                  <option value="">No portfolios</option>
                ) : (
                  portfolios.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))
                )}
              </select>
            </label>
          ) : null}

          {type === 'fund-summary' ? (
            <label style={{ display: 'grid', gap: 4 }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>Fund</span>
              <select value={fundId} onChange={(e) => setFundId(e.target.value)}>
                {funds.length === 0 ? (
                  <option value="">No funds</option>
                ) : (
                  funds.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.code} — {f.name}
                    </option>
                  ))
                )}
              </select>
            </label>
          ) : null}

          {type === 'investor-statement' ? (
            <label style={{ display: 'grid', gap: 4 }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>Investor</span>
              <select value={investorId} onChange={(e) => setInvestorId(e.target.value)}>
                {investors.length === 0 ? (
                  <option value="">No investors</option>
                ) : (
                  investors.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.code} — {inv.full_name}
                    </option>
                  ))
                )}
              </select>
            </label>
          ) : null}

          {(type === 'investor-statement' || type === 'audit') && (
            <>
              <label style={{ display: 'grid', gap: 4 }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>From</span>
                <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </label>
              <label style={{ display: 'grid', gap: 4 }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>To</span>
                <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </label>
            </>
          )}

          {type === 'audit' ? (
            <label style={{ display: 'grid', gap: 4 }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>Module</span>
              <input
                value={module}
                onChange={(e) => setModule(e.target.value)}
                placeholder="e.g. transactions"
              />
            </label>
          ) : null}
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void runPreview()}>
            Run preview
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={busy || !can('reports.export')}
            onClick={() => void downloadCsv()}
          >
            Download CSV
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => window.print()}>
            Print preview
          </button>
        </div>
      </div>

      <div className="card-surface" style={{ padding: '1.1rem' }}>
        <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Preview</h2>
        {!preview ? (
          <p style={{ color: 'var(--ink-muted)', margin: 0 }}>
            Select filters and run a preview. Empty result sets show below after run.
          </p>
        ) : table.rows.length === 0 ? (
          <p style={{ color: 'var(--ink-muted)', margin: 0 }}>
            No rows for this report with the current filters.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  {table.headers.map((h) => (
                    <th key={h} className={reportThClass(h)}>
                      {h.replace(/_/g, ' ')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, i) => (
                  <tr key={i}>
                    {table.headers.map((h) => (
                      <td key={h} className={reportThClass(h)}>
                        {reportCell(h, row[h])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {preview?.totals ? (
          <p style={{ marginTop: '0.75rem', fontSize: '0.9rem' }}>
            Totals — holdings: {preview.totals.holding_count}, total cost:{' '}
            {fmt(preview.totals.total_cost)}
          </p>
        ) : null}
        {preview?.calculation_notes?.length ? (
          <ul
            style={{
              marginTop: '0.75rem',
              paddingLeft: '1.1rem',
              color: 'var(--ink-muted)',
              fontSize: '0.8rem'
            }}
          >
            {preview.calculation_notes.map((n: string, i: number) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
};
