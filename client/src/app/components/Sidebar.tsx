import React from 'react';
import {
  LayoutDashboard,
  ClipboardCheck,
  HelpCircle,
  Briefcase,
  Landmark,
  Layers,
  ArrowLeftRight,
  LineChart,
  PieChart,
  Calculator,
  BadgeDollarSign,
  Users,
  UserPlus,
  UserMinus,
  PhoneCall,
  HandCoins,
  Banknote,
  Coins,
  BookOpen,
  BarChart3,
  Plug,
  UserCog,
  Shield,
  Settings,
  ScrollText
} from 'lucide-react';
import { APP_NAME, APP_TAGLINE } from '../utils/env';
import { ROUTES } from '../routes';
import { useAuth } from '../context/AuthContext';

const ICONS: Record<string, React.ComponentType<{ size?: number }>> = {
  LayoutDashboard,
  ClipboardCheck,
  HelpCircle,
  Briefcase,
  Landmark,
  Layers,
  ArrowLeftRight,
  LineChart,
  PieChart,
  Calculator,
  BadgeDollarSign,
  Users,
  UserPlus,
  UserMinus,
  PhoneCall,
  HandCoins,
  Banknote,
  Coins,
  BookOpen,
  BarChart3,
  Plug,
  UserCog,
  Shield,
  Settings,
  ScrollText
};

type NavItem = {
  route: string;
  label: string;
  icon: string;
  perm: string | string[];
};

type NavGroup = {
  section: string;
  items: NavItem[];
  /** Visually demoted secondary section */
  secondary?: boolean;
};

const NAV: NavGroup[] = [
  {
    section: 'Today',
    items: [
      {
        route: ROUTES.DASHBOARD,
        label: 'Dashboard',
        icon: 'LayoutDashboard',
        perm: ['dashboard.view', 'reports.view']
      },
      {
        route: ROUTES.APPROVALS,
        label: 'Approvals queue',
        icon: 'ClipboardCheck',
        perm: ['dashboard.view', 'reports.view']
      },
      {
        route: ROUTES.HOW_IT_WORKS,
        label: 'How it works',
        icon: 'HelpCircle',
        perm: ['dashboard.view', 'reports.view', 'funds.view', 'investors.view']
      }
    ]
  },
  {
    section: 'Funds & portfolios',
    items: [
      { route: ROUTES.FUNDS, label: 'Funds', icon: 'PieChart', perm: 'funds.view' },
      { route: ROUTES.PORTFOLIOS, label: 'Portfolios', icon: 'Briefcase', perm: 'portfolios.view' },
      { route: ROUTES.HOLDINGS, label: 'Holdings', icon: 'Layers', perm: 'holdings.view' },
      {
        route: ROUTES.TRANSACTIONS,
        label: 'Portfolio trades',
        icon: 'ArrowLeftRight',
        perm: 'transactions.view'
      },
      { route: ROUTES.ASSETS, label: 'Assets', icon: 'Landmark', perm: 'assets.view' }
    ]
  },
  {
    section: 'Investors & dealing',
    items: [
      { route: ROUTES.INVESTORS, label: 'Investors', icon: 'Users', perm: 'investors.view' },
      {
        route: ROUTES.SUBSCRIPTIONS,
        label: 'Subscriptions',
        icon: 'UserPlus',
        perm: 'subscriptions.view'
      },
      {
        route: ROUTES.REDEMPTIONS,
        label: 'Redemptions',
        icon: 'UserMinus',
        perm: 'redemptions.view'
      }
    ]
  },
  {
    section: 'Valuation & NAV',
    items: [
      { route: ROUTES.VALUATIONS, label: 'Market prices / Valuation', icon: 'LineChart', perm: 'valuations.view' },
      { route: ROUTES.NAV, label: 'NAV', icon: 'Calculator', perm: 'nav.view' },
      {
        route: ROUTES.UNIT_PRICING,
        label: 'Unit prices',
        icon: 'BadgeDollarSign',
        perm: 'unit_pricing.view'
      }
    ]
  },
  {
    section: 'Books & admin',
    secondary: true,
    items: [
      { route: ROUTES.ACCOUNTING, label: 'Accounting', icon: 'BookOpen', perm: 'accounting.view' },
      { route: ROUTES.REPORTS, label: 'Reports', icon: 'BarChart3', perm: 'reports.view' },
      { route: ROUTES.INTEGRATIONS, label: 'Integrations', icon: 'Plug', perm: 'integrations.view' },
      { route: ROUTES.USERS, label: 'Users', icon: 'UserCog', perm: 'users.view' },
      { route: ROUTES.ROLES, label: 'Roles', icon: 'Shield', perm: 'roles.view' },
      { route: ROUTES.SETTINGS, label: 'Settings', icon: 'Settings', perm: 'settings.view' },
      { route: ROUTES.AUDIT, label: 'Audit', icon: 'ScrollText', perm: 'audit.view' }
    ]
  },
  {
    section: 'Advanced (PE)',
    secondary: true,
    items: [
      {
        route: ROUTES.CAPITAL_CALLS,
        label: 'Capital Calls',
        icon: 'PhoneCall',
        perm: 'capital_calls.view'
      },
      {
        route: ROUTES.CONTRIBUTIONS,
        label: 'Contributions',
        icon: 'HandCoins',
        perm: ['contributions.view', 'capital_calls.view']
      },
      {
        route: ROUTES.DISTRIBUTIONS,
        label: 'Distributions',
        icon: 'Banknote',
        perm: 'distributions.view'
      },
      { route: ROUTES.DIVIDENDS, label: 'Dividends', icon: 'Coins', perm: 'dividends.view' }
    ]
  }
];

type Props = {
  route: string;
  onNavigate: (route: string) => void;
};

export const Sidebar: React.FC<Props> = ({ route, onNavigate }) => {
  const { can, organisation } = useAuth();

  return (
    <aside className="app-shell__sidebar" style={{ background: 'var(--brand-deep)', color: '#fff' }}>
      <div style={{ padding: '1.25rem 1.1rem 1rem', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <div
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: '1.55rem',
            lineHeight: 1.1,
            letterSpacing: '-0.02em'
          }}
        >
          {APP_NAME}
        </div>
        <div style={{ marginTop: 4, fontSize: '0.75rem', opacity: 0.72 }}>{APP_TAGLINE}</div>
        {organisation?.name ? (
          <div style={{ marginTop: 10, fontSize: '0.78rem', opacity: 0.85 }}>{organisation.name}</div>
        ) : null}
      </div>

      <nav style={{ padding: '0.75rem 0.65rem 1.5rem', display: 'grid', gap: '1rem' }}>
        {NAV.map((group) => {
          const items = group.items.filter((item) =>
            Array.isArray(item.perm) ? can(...item.perm) : can(item.perm)
          );
          if (!items.length) return null;
          return (
            <div key={group.section} style={group.secondary ? { opacity: 0.78 } : undefined}>
              <div
                style={{
                  padding: '0.25rem 0.55rem 0.45rem',
                  fontSize: '0.68rem',
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  opacity: group.secondary ? 0.42 : 0.55
                }}
              >
                {group.section}
              </div>
              <div style={{ display: 'grid', gap: 2 }}>
                {items.map((item) => {
                  const Icon = ICONS[item.icon] || LayoutDashboard;
                  const active = route === item.route;
                  return (
                    <button
                      key={item.route}
                      type="button"
                      onClick={() => onNavigate(item.route)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        width: '100%',
                        textAlign: 'left',
                        border: 'none',
                        cursor: 'pointer',
                        borderRadius: 10,
                        padding: group.secondary ? '0.45rem 0.65rem' : '0.55rem 0.65rem',
                        color: active ? '#fff' : 'rgba(255,255,255,0.82)',
                        background: active
                          ? 'linear-gradient(135deg, #0c2d48, #0d9488)'
                          : 'transparent',
                        fontSize: group.secondary ? '0.84rem' : undefined
                      }}
                    >
                      <Icon size={group.secondary ? 15 : 16} />
                      <span style={{ fontSize: group.secondary ? '0.84rem' : '0.9rem' }}>
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>
    </aside>
  );
};
