import React from 'react';
import { useAuth } from '../context/AuthContext';

const KPIS = [
  { label: 'AUM', value: '—', note: 'Calculations TBD' },
  { label: 'Active Funds', value: '0', note: 'Zero state' },
  { label: 'Portfolios', value: '0', note: 'Zero state' },
  { label: 'Pending Approvals', value: '0', note: 'Workflows TBD' },
  { label: 'NAV Runs', value: '0', note: 'Calculations TBD' },
  { label: 'Open Capital Calls', value: '0', note: 'Zero state' }
];

export const DashboardPage: React.FC = () => {
  const { user, organisation } = useAuth();

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div>
        <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
          Dashboard
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Welcome{user?.full_name ? `, ${user.full_name}` : ''}.{' '}
          {organisation?.name || 'Zigma-Alpha'} overview — operational metrics will populate as
          modules come online.
        </p>
      </div>

      <div className="kpi-grid">
        {KPIS.map((kpi) => (
          <div key={kpi.label} className="card-surface" style={{ padding: '1rem 1.1rem' }}>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', textTransform: 'uppercase' }}>
              {kpi.label}
            </div>
            <div style={{ fontSize: '1.7rem', fontWeight: 600, marginTop: 6 }}>{kpi.value}</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', marginTop: 4 }}>{kpi.note}</div>
          </div>
        ))}
      </div>

      <div className="card-surface" style={{ padding: '1.25rem' }}>
        <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Work queues</h2>
        <p style={{ color: 'var(--ink-muted)', marginBottom: 0 }}>
          Pending subscriptions, redemptions, NAV approvals, and integration exceptions will appear
          here in later phases.
        </p>
      </div>
    </div>
  );
};
