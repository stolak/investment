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
import { PlaceholderPage } from './pages/PlaceholderPage';
import { getRouteFromLocation, ROUTES, ROUTE_TITLES, setRouteInLocation } from './routes';
import { APP_NAME } from './utils/env';

export const App: React.FC = () => {
  const { user, loading, isAuthenticated, logout, can } = useAuth();
  const [route, setRoute] = useState(() => getRouteFromLocation() || ROUTES.DASHBOARD);
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    const onHash = () => setRoute(getRouteFromLocation() || ROUTES.DASHBOARD);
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

  const navigate = (next: string) => {
    setRoute(next);
    setRouteInLocation(next);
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
        <InvestorsPage />
      ) : (
        <PlaceholderPage title="Investors" description="You do not have permission to view investors." />
      );
      break;
    case ROUTES.FUNDS:
      content = can('funds.view') ? (
        <FundsPage />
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
    case ROUTES.SETTINGS:
      content = (
        <PlaceholderPage
          title="Settings"
          description="Organisation settings and system configuration will be built in a later phase."
        />
      );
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
          <button type="button" className="btn btn-ghost" onClick={logout}>
            <LogOut size={16} /> Sign out
          </button>
        </header>
        <main style={{ overflow: 'auto', padding: '1.25rem' }}>{content}</main>
      </div>
    </div>
  );
};
