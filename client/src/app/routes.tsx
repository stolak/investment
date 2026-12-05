export const ROUTES = {
  DASHBOARD: 'dashboard',
  PORTFOLIOS: 'portfolios',
  ASSETS: 'assets',
  HOLDINGS: 'holdings',
  TRANSACTIONS: 'transactions',
  VALUATIONS: 'valuations',
  FUNDS: 'funds',
  NAV: 'nav',
  UNIT_PRICING: 'unit_pricing',
  INVESTORS: 'investors',
  SUBSCRIPTIONS: 'subscriptions',
  REDEMPTIONS: 'redemptions',
  CAPITAL_CALLS: 'capital_calls',
  CONTRIBUTIONS: 'contributions',
  DISTRIBUTIONS: 'distributions',
  DIVIDENDS: 'dividends',
  ACCOUNTING: 'accounting',
  REPORTS: 'reports',
  INTEGRATIONS: 'integrations',
  USERS: 'users',
  ROLES: 'roles',
  SETTINGS: 'settings',
  AUDIT: 'audit'
} as const;

export type AppRoute = (typeof ROUTES)[keyof typeof ROUTES];

export function getRouteFromLocation(): string {
  const hash = window.location.hash.replace(/^#\/?/, '').trim();
  return hash.split('?')[0] || '';
}

export function setRouteInLocation(route: string) {
  window.location.hash = `#/${route}`;
}

export const ROUTE_TITLES: Record<string, string> = {
  [ROUTES.DASHBOARD]: 'Dashboard',
  [ROUTES.PORTFOLIOS]: 'Portfolios',
  [ROUTES.ASSETS]: 'Asset Register',
  [ROUTES.HOLDINGS]: 'Holdings',
  [ROUTES.TRANSACTIONS]: 'Investment Transactions',
  [ROUTES.VALUATIONS]: 'Market Valuation',
  [ROUTES.FUNDS]: 'Funds',
  [ROUTES.NAV]: 'NAV Management',
  [ROUTES.UNIT_PRICING]: 'Unit Pricing',
  [ROUTES.INVESTORS]: 'Investors',
  [ROUTES.SUBSCRIPTIONS]: 'Subscriptions',
  [ROUTES.REDEMPTIONS]: 'Redemptions',
  [ROUTES.CAPITAL_CALLS]: 'Capital Calls',
  [ROUTES.CONTRIBUTIONS]: 'Contributions',
  [ROUTES.DISTRIBUTIONS]: 'Distributions',
  [ROUTES.DIVIDENDS]: 'Dividends',
  [ROUTES.ACCOUNTING]: 'Accounting',
  [ROUTES.REPORTS]: 'Reports',
  [ROUTES.INTEGRATIONS]: 'Integrations',
  [ROUTES.USERS]: 'Users',
  [ROUTES.ROLES]: 'Roles & Permissions',
  [ROUTES.SETTINGS]: 'Settings',
  [ROUTES.AUDIT]: 'Audit Log'
};
