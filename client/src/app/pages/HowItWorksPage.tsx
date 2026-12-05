import React from 'react';
import { ROUTES, setRouteInLocation } from '../routes';

const STEPS: { n: number; title: string; body: string; route?: string; cta?: string }[] = [
  {
    n: 1,
    title: 'Create fund & portfolio',
    body: 'Set up the open-ended fund master, then link a portfolio for asset holdings and trades.',
    route: ROUTES.FUNDS,
    cta: 'Funds'
  },
  {
    n: 2,
    title: 'Onboard investor & open unit account',
    body: 'Capture KYC on the investor, then open a unit-holder account against the fund.',
    route: ROUTES.INVESTORS,
    cta: 'Investors'
  },
  {
    n: 3,
    title: 'Book portfolio trades & prices',
    body: 'Enter buys/sells on the portfolio, load market prices, and run a valuation.',
    route: ROUTES.TRANSACTIONS,
    cta: 'Portfolio trades'
  },
  {
    n: 4,
    title: 'Compute & publish NAV',
    body: 'Create a NAV run from the valuation, submit for approval, then publish. Publishing writes the dealing unit price.',
    route: ROUTES.NAV,
    cta: 'NAV'
  },
  {
    n: 5,
    title: 'Deal at published unit price',
    body: 'Subscriptions and redemptions default to the latest published NAV/unit price. Preview units, then maker-checker and post.',
    route: ROUTES.SUBSCRIPTIONS,
    cta: 'Subscriptions'
  },
  {
    n: 6,
    title: 'Clear approvals & reports',
    body: 'Work the Approvals queue, then use Reports for fund summary and investor statements. Journals sync to TradeStratix when mapped.',
    route: ROUTES.APPROVALS,
    cta: 'Approvals'
  }
];

export const HowItWorksPage: React.FC = () => {
  return (
    <div style={{ display: 'grid', gap: '1.25rem', maxWidth: 820 }}>
      <div>
        <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
          How it works
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Zigma-Alpha IMS is built around the <strong>unit trust (open-ended)</strong> lifecycle. Capital
          calls and PE menus live under Advanced and are optional.
        </p>
      </div>

      <div style={{ display: 'grid', gap: '0.85rem' }}>
        {STEPS.map((step, i) => (
          <div
            key={step.n}
            className="card-surface"
            style={{
              padding: '1.15rem 1.25rem',
              display: 'grid',
              gridTemplateColumns: 'auto 1fr auto',
              gap: '1rem',
              alignItems: 'center',
              position: 'relative'
            }}
          >
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: '50%',
                display: 'grid',
                placeItems: 'center',
                fontWeight: 700,
                color: '#fff',
                background: 'linear-gradient(135deg, #0c2d48, #0d9488)'
              }}
            >
              {step.n}
            </div>
            <div>
              <div style={{ fontWeight: 600 }}>{step.title}</div>
              <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)', fontSize: '0.9rem' }}>
                {step.body}
              </p>
              {i < STEPS.length - 1 ? (
                <div
                  aria-hidden
                  style={{
                    position: 'absolute',
                    left: 35,
                    top: '100%',
                    width: 2,
                    height: 14,
                    background: 'color-mix(in srgb, var(--teal, #0d9488) 35%, transparent)'
                  }}
                />
              ) : null}
            </div>
            {step.route && step.cta ? (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setRouteInLocation(step.route!)}
              >
                {step.cta} →
              </button>
            ) : null}
          </div>
        ))}
      </div>

      <div className="card-surface" style={{ padding: '1.1rem 1.25rem' }}>
        <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Maker-checker in one line</h2>
        <p style={{ margin: 0, color: 'var(--ink-muted)', fontSize: '0.9rem' }}>
          Draft → Submit → Approve (different user) → Post. Self-approve is blocked. Published NAV
          feeds the default subscription/redemption unit price.
        </p>
      </div>
    </div>
  );
};
