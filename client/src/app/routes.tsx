export const ROUTES = {
  DASHBOARD: 'dashboard',
  APPROVALS: 'approvals',
  HOW_IT_WORKS: 'how-it-works',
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

/** First path segment only (e.g. `funds` from `#/funds/abc`). */
export function getRouteFromLocation(): string {
  const hash = window.location.hash.replace(/^#\/?/, '').trim();
  const path = hash.split('?')[0] || '';
  return path.split('/').filter(Boolean)[0] || '';
}

/** Second path segment or `?id=` query (e.g. fund/investor hub id). */
export function getRouteParam(): string | null {
  const hash = window.location.hash.replace(/^#\/?/, '').trim();
  const [pathPart, queryPart] = hash.split('?');
  const segments = (pathPart || '').split('/').filter(Boolean);
  if (segments.length >= 2) return decodeURIComponent(segments[1]);
  if (queryPart) {
    const id = new URLSearchParams(queryPart).get('id');
    if (id) return id;
  }
  return null;
}

export function setRouteInLocation(route: string) {
  window.location.hash = `#/${route}`;
}

export const ROUTE_TITLES: Record<string, string> = {
  [ROUTES.DASHBOARD]: 'Dashboard',
  [ROUTES.APPROVALS]: 'Approvals queue',
  [ROUTES.HOW_IT_WORKS]: 'How it works',
  [ROUTES.PORTFOLIOS]: 'Portfolios',
  [ROUTES.ASSETS]: 'Asset Register',
  [ROUTES.HOLDINGS]: 'Holdings',
  [ROUTES.TRANSACTIONS]: 'Portfolio trades',
  [ROUTES.VALUATIONS]: 'Market Valuation',
  [ROUTES.FUNDS]: 'Funds',
  [ROUTES.NAV]: 'NAV Management',
  [ROUTES.UNIT_PRICING]: 'Unit prices',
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
