import React, { useEffect, useState } from 'react';
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { api } from '../utils/api';
import { alertError } from '../utils/alerts';
import { ROUTES, setRouteInLocation } from '../routes';

const PIE_COLORS = ['#0f766e', '#1e3a5f', '#b45309', '#64748b', '#0ea5e9', '#854d0e', '#475569'];

function fmt(n: number | null | undefined) {
  if (n == null || Number.isNaN(n)) return '—';
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(n);
}

type Summary = {
  kpis: { key: string; label: string; value: number; source: string }[];
  queues: {
    pending_transactions: number;
    pending_subscriptions: number;
    pending_redemptions: number;
    pending_nav: number;
    failed_syncs: number;
    open_capital_calls: number;
  };
  charts: {
    asset_allocation: { name: string; value: number }[];
    realised_vs_unrealised: { realised: number; unrealised: number };
    fund_nav: { fund_code: string; fund_name: string; nav: number; as_of: string }[];
  };
  recent_transactions: any[];
  calculation_notes: string[];
};

const QUEUE_LINKS: {
  key: keyof Summary['queues'];
  label: string;
  route: string;
  primary?: boolean;
}[] = [
  { key: 'pending_subscriptions', label: 'Pending subscriptions', route: ROUTES.SUBSCRIPTIONS, primary: true },
  { key: 'pending_redemptions', label: 'Pending redemptions', route: ROUTES.REDEMPTIONS, primary: true },
  { key: 'pending_nav', label: 'Pending NAV approvals', route: ROUTES.NAV, primary: true },
  { key: 'pending_transactions', label: 'Pending portfolio trades', route: ROUTES.TRANSACTIONS },
  { key: 'failed_syncs', label: 'Failed syncs', route: ROUTES.INTEGRATIONS },
  { key: 'open_capital_calls', label: 'Open capital calls (PE)', route: ROUTES.CAPITAL_CALLS }
];

export const DashboardPage: React.FC = () => {
  const { user, organisation, can } = useAuth();
  const [data, setData] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!can('dashboard.view')) {
      setLoading(false);
      setError('You do not have permission to view the dashboard.');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const summary = await api.dashboard.summary();
        if (!cancelled) {
          setData(summary);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError((err as Error).message);
          alertError((err as Error).message);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [can]);

  if (loading) {
    return <p style={{ color: 'var(--ink-muted)' }}>Loading dashboard…</p>;
  }

  if (error && !data) {
    return (
      <div className="card-surface" style={{ padding: '1.25rem' }}>
        <h1 className="display" style={{ margin: 0, fontSize: '1.5rem' }}>
          Dashboard
        </h1>
        <p style={{ color: 'var(--ink-muted)' }}>{error}</p>
      </div>
    );
  }

  const rvsu = data?.charts.realised_vs_unrealised;
  const glBar = [
    { name: 'Realised', value: rvsu?.realised ?? 0 },
    { name: 'Unrealised', value: rvsu?.unrealised ?? 0 }
  ];
  const allocation = data?.charts.asset_allocation || [];
  const fundNav = (data?.charts.fund_nav || []).map((f) => ({
    name: f.fund_code,
    nav: f.nav,
    as_of: f.as_of
  }));
  const needsActionTotal = QUEUE_LINKS.reduce(
    (sum, q) => sum + (data?.queues?.[q.key] ?? 0),
    0
  );

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div>
        <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
          Dashboard
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Welcome{user?.full_name ? `, ${user.full_name}` : ''}.{' '}
          {organisation?.name || 'Zigma-Alpha'} — unit trust operations at a glance.
        </p>
      </div>

      <div
        className="card-surface"
        style={{
          padding: '0.95rem 1.15rem',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 12,
          alignItems: 'center',
          background:
            'linear-gradient(135deg, color-mix(in srgb, #0c2d48 8%, transparent), color-mix(in srgb, #0d9488 10%, transparent))'
        }}
      >
        <div style={{ flex: 1, minWidth: 220 }}>
          <strong>Unit trust happy path:</strong> Fund → Investor → Valuation → Publish NAV →
          Subscribe/Redeem at published price → Approve &amp; post.
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setRouteInLocation(ROUTES.HOW_IT_WORKS)}
        >
          How it works →
        </button>
      </div>

      <div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            marginBottom: '0.65rem'
          }}
        >
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Needs action</h2>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setRouteInLocation(ROUTES.APPROVALS)}
          >
            Approvals queue ({needsActionTotal}) →
          </button>
        </div>
        <div
          style={{
            display: 'grid',
            gap: '0.85rem',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))'
          }}
        >
          {QUEUE_LINKS.map((q) => {
            const count = data?.queues?.[q.key] ?? 0;
            return (
              <button
                key={q.key}
                type="button"
                className="card-surface"
                onClick={() => setRouteInLocation(q.route)}
                style={{
                  padding: '1.05rem 1.1rem',
                  textAlign: 'left',
                  cursor: 'pointer',
                  border:
                    count > 0 && q.primary
                      ? '1px solid color-mix(in srgb, var(--teal, #0d9488) 50%, transparent)'
                      : undefined
                }}
              >
                <div
                  style={{
                    fontSize: '1.85rem',
                    fontWeight: 700,
                    color: count > 0 ? 'var(--teal, #0d9488)' : 'var(--ink-muted)'
                  }}
                >
                  {count}
                </div>
                <div style={{ fontSize: '0.9rem', marginTop: 4 }}>{q.label}</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="kpi-grid">
        {(data?.kpis || []).map((kpi) => (
          <div
            key={kpi.key}
            className="card-surface"
            style={{ padding: '1rem 1.1rem' }}
            title={kpi.source}
          >
            <div
              style={{
                fontSize: '0.78rem',
                color: 'var(--ink-muted)',
                textTransform: 'uppercase'
              }}
            >
              {kpi.label}
            </div>
            <div style={{ fontSize: '1.7rem', fontWeight: 600, marginTop: 6 }}>
              {typeof kpi.value === 'number' &&
              ['aum', 'total_invested_cost', 'realised_gl', 'unrealised_gl'].includes(kpi.key)
                ? fmt(kpi.value)
                : kpi.value}
            </div>
            <div
              style={{
                fontSize: '0.72rem',
                color: 'var(--ink-muted)',
                marginTop: 4,
                lineHeight: 1.35
              }}
            >
              {kpi.source}
            </div>
          </div>
        ))}
        {!data?.kpis?.length ? (
          <div className="card-surface" style={{ padding: '1rem', gridColumn: '1 / -1' }}>
            <p style={{ margin: 0, color: 'var(--ink-muted)' }}>No KPI data available yet.</p>
          </div>
        ) : null}
      </div>

      <div
        style={{
          display: 'grid',
          gap: '1rem',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))'
        }}
      >
        <div className="card-surface" style={{ padding: '1.1rem' }}>
          <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Asset allocation</h2>
          {allocation.length === 0 || allocation.every((a) => !a.value) ? (
            <p style={{ color: 'var(--ink-muted)', margin: 0 }}>
              No active holdings to allocate. Add holdings or complete a valuation.
            </p>
          ) : (
            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={allocation}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={75}
                    label={({ name }) => name}
                  >
                    {allocation.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => fmt(Number(v))} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card-surface" style={{ padding: '1.1rem' }}>
          <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Realised vs unrealised</h2>
          {glBar.every((b) => !b.value) ? (
            <p style={{ color: 'var(--ink-muted)', margin: 0 }}>
              No realised or unrealised G/L yet (posted sells / completed valuations).
            </p>
          ) : (
            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer>
                <BarChart data={glBar}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip formatter={(v) => fmt(Number(v))} />
                  <Bar dataKey="value" fill="#0f766e" name="Amount" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card-surface" style={{ padding: '1.1rem' }}>
          <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Fund NAV</h2>
          {fundNav.length === 0 ? (
            <p style={{ color: 'var(--ink-muted)', margin: 0 }}>
              No published NAV records. Publish a NAV run to populate this chart.
            </p>
          ) : (
            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer>
                <BarChart data={fundNav}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip
                    formatter={(v) => fmt(Number(v))}
                    labelFormatter={(label, payload) => {
                      const asOf = (payload?.[0]?.payload as { as_of?: string })?.as_of;
                      return asOf ? `${label} (as of ${asOf})` : String(label);
                    }}
                  />
                  <Bar dataKey="nav" fill="#1e3a5f" name="NAV" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="card-surface" style={{ padding: '1.1rem' }}>
        <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Recent posted transactions</h2>
        {!data?.recent_transactions?.length ? (
          <p style={{ color: 'var(--ink-muted)', margin: 0 }}>
            No posted investment transactions yet.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Type</th>
                  <th>Asset</th>
                  <th className="num">Net</th>
                </tr>
              </thead>
              <tbody>
                {data.recent_transactions.map((t) => (
                  <tr key={t.id}>
                    <td>{t.code}</td>
                    <td style={{ textTransform: 'uppercase' }}>{t.txn_type}</td>
                    <td>{t.asset?.code || '—'}</td>
                    <td className="num">{fmt(t.net_amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {data?.calculation_notes?.length ? (
        <div className="card-surface" style={{ padding: '1rem 1.1rem' }}>
          <h2 style={{ marginTop: 0, fontSize: '0.95rem' }}>Calculation notes</h2>
          <ul style={{ margin: 0, paddingLeft: '1.1rem', color: 'var(--ink-muted)', fontSize: '0.85rem' }}>
            {data.calculation_notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
};
