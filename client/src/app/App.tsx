import React, { useEffect, useState } from 'react';
import { LogOut, Menu } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import { Sidebar } from './components/Sidebar';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { UsersPage } from './pages/UsersPage';
import { AuditPage } from './pages/AuditPage';
import { InvestorsPage } from './pages/InvestorsPage';
import { FundsPage } from './pages/FundsPage';
import { AssetsPage } from './pages/AssetsPage';
import { PortfoliosPage } from './pages/PortfoliosPage';
import { HoldingsPage } from './pages/HoldingsPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { AccountingPage } from './pages/AccountingPage';
import { SubscriptionsPage } from './pages/SubscriptionsPage';
import { RedemptionsPage } from './pages/RedemptionsPage';
import { CapitalCallsPage } from './pages/CapitalCallsPage';
import { DistributionsPage } from './pages/DistributionsPage';
import { DividendsPage } from './pages/DividendsPage';
import { ValuationsPage } from './pages/ValuationsPage';
import { NavPage } from './pages/NavPage';
import { UnitPricingPage } from './pages/UnitPricingPage';
import { IntegrationsPage } from './pages/IntegrationsPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { ApprovalsPage } from './pages/ApprovalsPage';
import { HowItWorksPage } from './pages/HowItWorksPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import {
  getRouteFromLocation,
  getRouteParam,
  ROUTES,
  ROUTE_TITLES,
  setRouteInLocation
} from './routes';
import { APP_NAME } from './utils/env';
import { api } from './utils/api';

export const App: React.FC = () => {
  const { user, loading, isAuthenticated, logout, can } = useAuth();
  const [route, setRoute] = useState(() => getRouteFromLocation() || ROUTES.DASHBOARD);
  const [routeParam, setRouteParam] = useState(() => getRouteParam());
  const [navOpen, setNavOpen] = useState(false);
  const [pendingApprovals, setPendingApprovals] = useState(0);

  useEffect(() => {
    const onHash = () => {
      setRoute(getRouteFromLocation() || ROUTES.DASHBOARD);
      setRouteParam(getRouteParam());
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    setNavOpen(false);
  }, [route]);

  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNavOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navOpen]);

  useEffect(() => {
    if (!isAuthenticated || !can('dashboard.view')) {
      setPendingApprovals(0);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const counts = await api.notifications.pendingCounts();
        if (!cancelled) setPendingApprovals(Number(counts.pending_approvals) || 0);
      } catch {
        if (!cancelled) setPendingApprovals(0);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, can, route]);

  const navigate = (next: string) => {
    setRouteInLocation(next);
    setRoute(getRouteFromLocation() || next.split('/')[0] || ROUTES.DASHBOARD);
    setRouteParam(getRouteParam());
    setNavOpen(false);
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
        Loading {APP_NAME}…
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  let content: React.ReactNode;
  switch (route) {
    case ROUTES.DASHBOARD:
      content = <DashboardPage />;
      break;
    case ROUTES.APPROVALS:
      content = can('dashboard.view') ? (
        <ApprovalsPage />
      ) : (
        <PlaceholderPage title="Approvals" description="You do not have permission to view approvals." />
      );
      break;
    case ROUTES.HOW_IT_WORKS:
      content = <HowItWorksPage />;
      break;
    case ROUTES.USERS:
      content = can('users.view') ? (
        <UsersPage initialTab="users" />
      ) : (
        <PlaceholderPage title="Users" description="You do not have permission to view users." />
      );
      break;
    case ROUTES.ROLES:
      content = can('roles.view') ? (
        <UsersPage initialTab="roles" />
      ) : (
        <PlaceholderPage title="Roles" description="You do not have permission to view roles." />
      );
      break;
    case ROUTES.AUDIT:
      content = can('audit.view') ? (
        <AuditPage />
      ) : (
        <PlaceholderPage title="Audit Log" description="You do not have permission to view audit logs." />
      );
      break;
    case ROUTES.INVESTORS:
      content = can('investors.view') ? (
        <InvestorsPage detailId={routeParam} />
      ) : (
        <PlaceholderPage title="Investors" description="You do not have permission to view investors." />
      );
      break;
    case ROUTES.FUNDS:
      content = can('funds.view') ? (
        <FundsPage detailId={routeParam} />
      ) : (
        <PlaceholderPage title="Funds" description="You do not have permission to view funds." />
      );
      break;
    case ROUTES.ASSETS:
      content = can('assets.view') ? (
        <AssetsPage />
      ) : (
        <PlaceholderPage
          title="Asset Register"
          description="You do not have permission to view assets."
        />
      );
      break;
    case ROUTES.PORTFOLIOS:
      content = can('portfolios.view') ? (
        <PortfoliosPage />
      ) : (
        <PlaceholderPage
          title="Portfolios"
          description="You do not have permission to view portfolios."
        />
      );
      break;
    case ROUTES.HOLDINGS:
      content = can('holdings.view') ? (
        <HoldingsPage />
      ) : (
        <PlaceholderPage
          title="Holdings"
          description="You do not have permission to view holdings."
        />
      );
      break;
    case ROUTES.TRANSACTIONS:
      content = can('transactions.view') ? (
        <TransactionsPage />
      ) : (
        <PlaceholderPage
          title="Investment Transactions"
          description="You do not have permission to view transactions."
        />
      );
      break;
    case ROUTES.ACCOUNTING:
      content = can('accounting.view') ? (
        <AccountingPage />
      ) : (
        <PlaceholderPage
          title="Accounting"
          description="You do not have permission to view accounting."
        />
      );
      break;
    case ROUTES.SUBSCRIPTIONS:
      content = can('subscriptions.view') ? (
        <SubscriptionsPage />
      ) : (
        <PlaceholderPage
          title="Subscriptions"
          description="You do not have permission to view subscriptions."
        />
      );
      break;
    case ROUTES.REDEMPTIONS:
      content = can('redemptions.view') ? (
        <RedemptionsPage />
      ) : (
        <PlaceholderPage
          title="Redemptions"
          description="You do not have permission to view redemptions."
        />
      );
      break;
    case ROUTES.CAPITAL_CALLS:
      content = can('capital_calls.view') ? (
        <CapitalCallsPage />
      ) : (
        <PlaceholderPage
          title="Capital Calls"
          description="You do not have permission to view capital calls."
        />
      );
      break;
    case ROUTES.CONTRIBUTIONS:
      // Contributions are recorded as capital-call allocation payments
      content = can('contributions.view') || can('capital_calls.view') ? (
        <CapitalCallsPage />
      ) : (
        <PlaceholderPage
          title="Contributions"
          description="You do not have permission to view contributions."
        />
      );
      break;
    case ROUTES.DISTRIBUTIONS:
      content = can('distributions.view') ? (
        <DistributionsPage />
      ) : (
        <PlaceholderPage
          title="Distributions"
          description="You do not have permission to view distributions."
        />
      );
      break;
    case ROUTES.DIVIDENDS:
      content = can('dividends.view') ? (
        <DividendsPage />
      ) : (
        <PlaceholderPage
          title="Dividends"
          description="You do not have permission to view dividends."
        />
      );
      break;
    case ROUTES.VALUATIONS:
      content = can('valuations.view') ? (
        <ValuationsPage />
      ) : (
        <PlaceholderPage
          title="Market Valuation"
          description="You do not have permission to view valuations."
        />
      );
      break;
    case ROUTES.NAV:
      content = can('nav.view') ? (
        <NavPage />
      ) : (
        <PlaceholderPage title="NAV Management" description="You do not have permission to view NAV." />
      );
      break;
    case ROUTES.UNIT_PRICING:
      content = can('unit_pricing.view') ? (
        <UnitPricingPage />
      ) : (
        <PlaceholderPage
          title="Unit Pricing"
          description="You do not have permission to view unit pricing."
        />
      );
      break;
    case ROUTES.INTEGRATIONS:
      content = can('integrations.view') ? (
        <IntegrationsPage />
      ) : (
        <PlaceholderPage
          title="Integrations"
          description="You do not have permission to view integrations."
        />
      );
      break;
    case ROUTES.REPORTS:
      content = can('reports.view') ? (
        <ReportsPage />
      ) : (
        <PlaceholderPage
          title="Reports"
          description="You do not have permission to view reports."
        />
      );
      break;
    case ROUTES.SETTINGS:
      content = <SettingsPage />;
      break;
    default: {
      const title = ROUTE_TITLES[route] || route;
      content = <PlaceholderPage title={title} />;
      break;
    }
  }

  return (
    <div className={`app-shell${navOpen ? ' is-nav-open' : ''}`}>
      <Sidebar route={route} onNavigate={navigate} />
      <div className="app-shell__main" style={{ minWidth: 0, display: 'grid', gridTemplateRows: 'auto 1fr' }}>
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '0.85rem 1.25rem',
            borderBottom: '1px solid var(--line)',
            background: 'color-mix(in srgb, var(--bg-elevated) 92%, transparent)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              className="btn btn-ghost"
              aria-label="Open navigation"
              onClick={() => setNavOpen((v) => !v)}
              style={{ display: 'none' }}
            >
              <Menu size={18} />
            </button>
            <div>
              <div style={{ fontWeight: 600 }}>{ROUTE_TITLES[route] || APP_NAME}</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                {user?.full_name} · {user?.role}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {can('dashboard.view') && pendingApprovals > 0 ? (
              <button
                type="button"
                className="btn btn-ghost"
                title="Pending approvals"
                onClick={() => navigate(ROUTES.APPROVALS)}
                style={{ position: 'relative' }}
              >
                Approvals
                <span
                  style={{
                    marginLeft: 6,
                    background: '#b45309',
                    color: '#fff',
                    borderRadius: 999,
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    padding: '1px 7px',
                    minWidth: 18,
                    display: 'inline-block',
                    textAlign: 'center'
                  }}
                >
                  {pendingApprovals > 99 ? '99+' : pendingApprovals}
                </span>
              </button>
            ) : null}
            <button type="button" className="btn btn-ghost" onClick={logout}>
              <LogOut size={16} /> Sign out
            </button>
          </div>
        </header>
        <main style={{ overflow: 'auto', padding: '1.25rem' }}>{content}</main>
      </div>
    </div>
  );
};
