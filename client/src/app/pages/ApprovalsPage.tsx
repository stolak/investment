import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../utils/api';
import { alertError } from '../utils/alerts';
import { ROUTES, setRouteInLocation } from '../routes';

type Queues = {
  pending_transactions: number;
  pending_subscriptions: number;
  pending_redemptions: number;
  pending_nav: number;
  failed_syncs: number;
  open_capital_calls: number;
};

const QUEUE_ITEMS: {
  key: keyof Queues;
  label: string;
  hint: string;
  route: string;
  primary?: boolean;
}[] = [
  {
    key: 'pending_subscriptions',
    label: 'Subscriptions awaiting approval',
    hint: 'Maker-checker on unit trust subscriptions',
    route: ROUTES.SUBSCRIPTIONS,
    primary: true
  },
  {
    key: 'pending_redemptions',
    label: 'Redemptions awaiting approval',
    hint: 'Maker-checker on unit trust redemptions',
    route: ROUTES.REDEMPTIONS,
    primary: true
  },
  {
    key: 'pending_nav',
    label: 'NAV awaiting approval / publish',
    hint: 'Publish NAV to unlock dealing prices',
    route: ROUTES.NAV,
    primary: true
  },
  {
    key: 'pending_transactions',
    label: 'Portfolio trades pending',
    hint: 'Investment transactions awaiting approval',
    route: ROUTES.TRANSACTIONS
  },
  {
    key: 'failed_syncs',
    label: 'Failed TradeStratix syncs',
    hint: 'Retry from Integrations',
    route: ROUTES.INTEGRATIONS
  },
  {
    key: 'open_capital_calls',
    label: 'Open capital calls (PE)',
    hint: 'Advanced closed-end workflow',
    route: ROUTES.CAPITAL_CALLS
  }
];

export const ApprovalsPage: React.FC = () => {
  const { can } = useAuth();
  const [queues, setQueues] = useState<Queues | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!can('dashboard.view')) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const summary = await api.dashboard.summary();
        if (!cancelled) setQueues(summary.queues || null);
      } catch (e: any) {
        if (!cancelled) await alertError('Approvals', e.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [can]);

  if (!can('dashboard.view')) {
    return (
      <div className="card-surface" style={{ padding: '1.25rem' }}>
        <p style={{ color: 'var(--ink-muted)' }}>You do not have permission to view approvals.</p>
      </div>
    );
  }

  if (loading) {
    return <p style={{ color: 'var(--ink-muted)' }}>Loading approvals queue…</p>;
  }

  const total = QUEUE_ITEMS.reduce((sum, q) => sum + (queues?.[q.key] ?? 0), 0);

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div>
        <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
          Approvals queue
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Open a queue below, then approve as a different user than the creator (e.g. fund
          accountant or managing director). Self-approve is blocked.
          {total === 0
            ? ' Nothing pending right now.'
            : ` ${total} item(s) across queues.`}
        </p>
      </div>

      <div
        style={{
          display: 'grid',
          gap: '1rem',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))'
        }}
      >
        {QUEUE_ITEMS.map((item) => {
          const count = queues?.[item.key] ?? 0;
          return (
            <div
              key={item.key}
              className="card-surface"
              style={{
                padding: '1.15rem',
                border:
                  count > 0 && item.primary
                    ? '1px solid color-mix(in srgb, var(--teal, #0d9488) 45%, transparent)'
                    : undefined
              }}
            >
              <div
                style={{
                  fontSize: '2rem',
                  fontWeight: 700,
                  color: count > 0 ? 'var(--teal, #0d9488)' : 'var(--ink-muted)'
                }}
              >
                {count}
              </div>
              <div style={{ fontWeight: 600, marginTop: 4 }}>{item.label}</div>
              <p style={{ margin: '0.35rem 0 0.85rem', color: 'var(--ink-muted)', fontSize: '0.85rem' }}>
                {item.hint}
              </p>
              <button
                type="button"
                className={count > 0 ? 'btn btn-primary' : 'btn btn-ghost'}
                onClick={() => setRouteInLocation(item.route)}
              >
                Go to module →
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
