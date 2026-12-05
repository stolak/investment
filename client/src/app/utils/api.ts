import { API_URL } from './env';
import { storage } from './storage';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = storage.getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined)
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || data.message || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  auth: {
    login: (username: string, password: string) =>
      request<{
        token: string;
        user: any;
        organisation: any;
        permissions: string[];
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password })
      }),
    me: () => request<any>('/auth/me'),
    demoUsers: () =>
      request<{
        accounts: Array<{
          username: string;
          full_name: string;
          label: string;
          role: string;
        }>;
      }>('/auth/demo-users')
  },
  users: {
    list: () => request<any[]>('/users'),
    get: (id: string) => request<any>(`/users/${id}`),
    create: (body: Record<string, unknown>) =>
      request<any>('/users', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: Record<string, unknown>) =>
      request<any>(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(body) })
  },
  rbac: {
    roles: () => request<any[]>('/rbac/roles'),
    role: (id: string) => request<any>(`/rbac/roles/${id}`),
    createRole: (body: Record<string, unknown>) =>
      request<any>('/rbac/roles', { method: 'POST', body: JSON.stringify(body) }),
    permissions: () => request<any[]>('/rbac/permissions'),
    menus: () => request<any[]>('/rbac/menus'),
    myMenus: () => request<any[]>('/rbac/me/menus'),
    myPermissions: () => request<{ permissions: string[] }>('/rbac/me/permissions'),
    updateRoleAccess: (id: string, body: Record<string, unknown>) =>
      request<any>(`/rbac/roles/${id}/access`, {
        method: 'PUT',
        body: JSON.stringify(body)
      })
  },
  audit: {
    list: (module?: string) =>
      request<any[]>(`/audit${module ? `?module=${encodeURIComponent(module)}` : ''}`)
  },
  investors: {
    list: (params?: { q?: string; status?: string; kyc_status?: string }) => {
      const qs = new URLSearchParams();
      if (params?.q) qs.set('q', params.q);
      if (params?.status) qs.set('status', params.status);
      if (params?.kyc_status) qs.set('kyc_status', params.kyc_status);
      const q = qs.toString();
      return request<any[]>(`/investors${q ? `?${q}` : ''}`);
    },
    get: (id: string) => request<any>(`/investors/${id}`),
    create: (body: Record<string, unknown>) =>
      request<any>('/investors', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: Record<string, unknown>) =>
      request<any>(`/investors/${id}`, { method: 'PATCH', body: JSON.stringify(body) })
  },
  unitHolders: {
    listAll: (params?: { fund_id?: string; investor_id?: string }) => {
      const qs = new URLSearchParams();
      if (params?.fund_id) qs.set('fund_id', params.fund_id);
      if (params?.investor_id) qs.set('investor_id', params.investor_id);
      const q = qs.toString();
      return request<any[]>(`/investors/unit-holders${q ? `?${q}` : ''}`);
    },
    list: (investorId: string) => request<any[]>(`/investors/${investorId}/unit-holders`),
    create: (investorId: string, body: Record<string, unknown>) =>
      request<any>(`/investors/${investorId}/unit-holders`, {
        method: 'POST',
        body: JSON.stringify(body)
      }),
    update: (id: string, body: Record<string, unknown>) =>
      request<any>(`/investors/unit-holders/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body)
      })
  },
  funds: {
    list: (params?: { q?: string; status?: string }) => {
      const qs = new URLSearchParams();
      if (params?.q) qs.set('q', params.q);
      if (params?.status) qs.set('status', params.status);
      const q = qs.toString();
      return request<any[]>(`/funds${q ? `?${q}` : ''}`);
    },
    get: (id: string) => request<any>(`/funds/${id}`),
    create: (body: Record<string, unknown>) =>
      request<any>('/funds', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: Record<string, unknown>) =>
      request<any>(`/funds/${id}`, { method: 'PATCH', body: JSON.stringify(body) })
  },
  assets: {
    list: (params?: { q?: string; status?: string }) => {
      const qs = new URLSearchParams();
      if (params?.q) qs.set('q', params.q);
      if (params?.status) qs.set('status', params.status);
      const q = qs.toString();
      return request<any[]>(`/assets${q ? `?${q}` : ''}`);
    },
    get: (id: string) => request<any>(`/assets/${id}`),
    create: (body: Record<string, unknown>) =>
      request<any>('/assets', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: Record<string, unknown>) =>
      request<any>(`/assets/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    listCategories: () => request<any[]>('/assets/categories'),
    createCategory: (body: Record<string, unknown>) =>
      request<any>('/assets/categories', { method: 'POST', body: JSON.stringify(body) })
  },
  portfolios: {
    list: (params?: { q?: string; status?: string }) => {
      const qs = new URLSearchParams();
      if (params?.q) qs.set('q', params.q);
      if (params?.status) qs.set('status', params.status);
      const q = qs.toString();
      return request<any[]>(`/portfolios${q ? `?${q}` : ''}`);
    },
    get: (id: string) => request<any>(`/portfolios/${id}`),
    create: (body: Record<string, unknown>) =>
      request<any>('/portfolios', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: Record<string, unknown>) =>
      request<any>(`/portfolios/${id}`, { method: 'PATCH', body: JSON.stringify(body) })
  },
  holdings: {
    list: (params?: { portfolio_id?: string; asset_id?: string; q?: string }) => {
      const qs = new URLSearchParams();
      if (params?.portfolio_id) qs.set('portfolio_id', params.portfolio_id);
      if (params?.asset_id) qs.set('asset_id', params.asset_id);
      if (params?.q) qs.set('q', params.q);
      const q = qs.toString();
      return request<any[]>(`/holdings${q ? `?${q}` : ''}`);
    },
    get: (id: string) => request<any>(`/holdings/${id}`)
  },
  transactions: {
    list: (params?: {
      portfolio_id?: string;
      asset_id?: string;
      status?: string;
      txn_type?: string;
      q?: string;
    }) => {
      const qs = new URLSearchParams();
      if (params?.portfolio_id) qs.set('portfolio_id', params.portfolio_id);
      if (params?.asset_id) qs.set('asset_id', params.asset_id);
      if (params?.status) qs.set('status', params.status);
      if (params?.txn_type) qs.set('txn_type', params.txn_type);
      if (params?.q) qs.set('q', params.q);
      const q = qs.toString();
      return request<any[]>(`/transactions${q ? `?${q}` : ''}`);
    },
    get: (id: string) => request<any>(`/transactions/${id}`),
    create: (body: Record<string, unknown>) =>
      request<any>('/transactions', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: Record<string, unknown>) =>
      request<any>(`/transactions/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    submit: (id: string) =>
      request<any>(`/transactions/${id}/submit`, { method: 'POST', body: '{}' }),
    approve: (id: string) =>
      request<any>(`/transactions/${id}/approve`, { method: 'POST', body: '{}' }),
    reject: (id: string, body: Record<string, unknown>) =>
      request<any>(`/transactions/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify(body)
      }),
    post: (id: string) =>
      request<any>(`/transactions/${id}/post`, { method: 'POST', body: '{}' })
  },
  journals: {
    list: (params?: { q?: string; status?: string; source_type?: string }) => {
      const qs = new URLSearchParams();
      if (params?.q) qs.set('q', params.q);
      if (params?.status) qs.set('status', params.status);
      if (params?.source_type) qs.set('source_type', params.source_type);
      const q = qs.toString();
      return request<any[]>(`/journals${q ? `?${q}` : ''}`);
    },
    get: (id: string) => request<any>(`/journals/${id}`),
    reverse: (id: string) =>
      request<any>(`/journals/${id}/reverse`, { method: 'POST', body: '{}' })
  },
  accounting: {
    listDefaults: () => request<any[]>('/accounting/defaults'),
    upsertDefault: (body: Record<string, unknown>) =>
      request<any>('/accounting/defaults', { method: 'PUT', body: JSON.stringify(body) })
  },
  subscriptions: {
    list: (params?: { status?: string; fund_id?: string; q?: string }) => {
      const qs = new URLSearchParams();
      if (params?.status) qs.set('status', params.status);
      if (params?.fund_id) qs.set('fund_id', params.fund_id);
      if (params?.q) qs.set('q', params.q);
      const q = qs.toString();
      return request<any[]>(`/subscriptions${q ? `?${q}` : ''}`);
    },
    get: (id: string) => request<any>(`/subscriptions/${id}`),
    create: (body: Record<string, unknown>) =>
      request<any>('/subscriptions', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: Record<string, unknown>) =>
      request<any>(`/subscriptions/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    submit: (id: string) =>
      request<any>(`/subscriptions/${id}/submit`, { method: 'POST', body: '{}' }),
    approve: (id: string) =>
      request<any>(`/subscriptions/${id}/approve`, { method: 'POST', body: '{}' }),
    reject: (id: string, body: Record<string, unknown>) =>
      request<any>(`/subscriptions/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify(body)
      }),
    post: (id: string) =>
      request<any>(`/subscriptions/${id}/post`, { method: 'POST', body: '{}' })
  },
  redemptions: {
    list: (params?: { status?: string; fund_id?: string; q?: string }) => {
      const qs = new URLSearchParams();
      if (params?.status) qs.set('status', params.status);
      if (params?.fund_id) qs.set('fund_id', params.fund_id);
      if (params?.q) qs.set('q', params.q);
      const q = qs.toString();
      return request<any[]>(`/redemptions${q ? `?${q}` : ''}`);
    },
    get: (id: string) => request<any>(`/redemptions/${id}`),
    create: (body: Record<string, unknown>) =>
      request<any>('/redemptions', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: Record<string, unknown>) =>
      request<any>(`/redemptions/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    submit: (id: string) =>
      request<any>(`/redemptions/${id}/submit`, { method: 'POST', body: '{}' }),
    approve: (id: string) =>
      request<any>(`/redemptions/${id}/approve`, { method: 'POST', body: '{}' }),
    reject: (id: string, body: Record<string, unknown>) =>
      request<any>(`/redemptions/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify(body)
      }),
    post: (id: string) =>
      request<any>(`/redemptions/${id}/post`, { method: 'POST', body: '{}' })
  },
  capitalCalls: {
    list: (params?: { status?: string; fund_id?: string; q?: string }) => {
      const qs = new URLSearchParams();
      if (params?.status) qs.set('status', params.status);
      if (params?.fund_id) qs.set('fund_id', params.fund_id);
      if (params?.q) qs.set('q', params.q);
      const q = qs.toString();
      return request<any[]>(`/capital-calls${q ? `?${q}` : ''}`);
    },
    get: (id: string) => request<any>(`/capital-calls/${id}`),
    create: (body: Record<string, unknown>) =>
      request<any>('/capital-calls', { method: 'POST', body: JSON.stringify(body) }),
    submit: (id: string) =>
      request<any>(`/capital-calls/${id}/submit`, { method: 'POST', body: '{}' }),
    approve: (id: string) =>
      request<any>(`/capital-calls/${id}/approve`, { method: 'POST', body: '{}' }),
    reject: (id: string, body: Record<string, unknown>) =>
      request<any>(`/capital-calls/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify(body)
      }),
    payAllocation: (id: string, allocId: string, body: Record<string, unknown>) =>
      request<any>(`/capital-calls/${id}/allocations/${allocId}/pay`, {
        method: 'POST',
        body: JSON.stringify(body)
      })
  },
  distributions: {
    list: (params?: { status?: string; fund_id?: string; q?: string }) => {
      const qs = new URLSearchParams();
      if (params?.status) qs.set('status', params.status);
      if (params?.fund_id) qs.set('fund_id', params.fund_id);
      if (params?.q) qs.set('q', params.q);
      const q = qs.toString();
      return request<any[]>(`/distributions${q ? `?${q}` : ''}`);
    },
    get: (id: string) => request<any>(`/distributions/${id}`),
    create: (body: Record<string, unknown>) =>
      request<any>('/distributions', { method: 'POST', body: JSON.stringify(body) }),
    submit: (id: string) =>
      request<any>(`/distributions/${id}/submit`, { method: 'POST', body: '{}' }),
    approve: (id: string) =>
      request<any>(`/distributions/${id}/approve`, { method: 'POST', body: '{}' }),
    reject: (id: string, body: Record<string, unknown>) =>
      request<any>(`/distributions/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify(body)
      }),
    payAllocation: (id: string, allocId: string, body: Record<string, unknown>) =>
      request<any>(`/distributions/${id}/allocations/${allocId}/pay`, {
        method: 'POST',
        body: JSON.stringify(body)
      })
  },
  dividends: {
    list: (params?: { status?: string; fund_id?: string; q?: string }) => {
      const qs = new URLSearchParams();
      if (params?.status) qs.set('status', params.status);
      if (params?.fund_id) qs.set('fund_id', params.fund_id);
      if (params?.q) qs.set('q', params.q);
      const q = qs.toString();
      return request<any[]>(`/dividends${q ? `?${q}` : ''}`);
    },
    get: (id: string) => request<any>(`/dividends/${id}`),
    create: (body: Record<string, unknown>) =>
      request<any>('/dividends', { method: 'POST', body: JSON.stringify(body) }),
    submit: (id: string) =>
      request<any>(`/dividends/${id}/submit`, { method: 'POST', body: '{}' }),
    approve: (id: string) =>
      request<any>(`/dividends/${id}/approve`, { method: 'POST', body: '{}' }),
    reject: (id: string, body: Record<string, unknown>) =>
      request<any>(`/dividends/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify(body)
      }),
    payEntitlement: (id: string, entitlementId: string, body: Record<string, unknown>) =>
      request<any>(`/dividends/${id}/entitlements/${entitlementId}/pay`, {
        method: 'POST',
        body: JSON.stringify(body)
      })
  },
  marketPrices: {
    list: (params?: { asset_id?: string; from?: string; to?: string }) => {
      const qs = new URLSearchParams();
      if (params?.asset_id) qs.set('asset_id', params.asset_id);
      if (params?.from) qs.set('from', params.from);
      if (params?.to) qs.set('to', params.to);
      const q = qs.toString();
      return request<any[]>(`/market-prices${q ? `?${q}` : ''}`);
    },
    upsert: (body: Record<string, unknown>) =>
      request<any>('/market-prices', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: Record<string, unknown>) =>
      request<any>(`/market-prices/${id}`, { method: 'PATCH', body: JSON.stringify(body) })
  },
  valuations: {
    list: (params?: { portfolio_id?: string; status?: string; fund_id?: string }) => {
      const qs = new URLSearchParams();
      if (params?.portfolio_id) qs.set('portfolio_id', params.portfolio_id);
      if (params?.status) qs.set('status', params.status);
      if (params?.fund_id) qs.set('fund_id', params.fund_id);
      const q = qs.toString();
      return request<any[]>(`/valuations${q ? `?${q}` : ''}`);
    },
    get: (id: string) => request<any>(`/valuations/${id}`),
    create: (body: Record<string, unknown>) =>
      request<any>('/valuations', { method: 'POST', body: JSON.stringify(body) })
  },
  nav: {
    list: (params?: { fund_id?: string; status?: string }) => {
      const qs = new URLSearchParams();
      if (params?.fund_id) qs.set('fund_id', params.fund_id);
      if (params?.status) qs.set('status', params.status);
      const q = qs.toString();
      return request<any[]>(`/nav${q ? `?${q}` : ''}`);
    },
    get: (id: string) => request<any>(`/nav/${id}`),
    create: (body: Record<string, unknown>) =>
      request<any>('/nav', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: Record<string, unknown>) =>
      request<any>(`/nav/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    submit: (id: string) => request<any>(`/nav/${id}/submit`, { method: 'POST', body: '{}' }),
    approve: (id: string) => request<any>(`/nav/${id}/approve`, { method: 'POST', body: '{}' }),
    reject: (id: string, body: Record<string, unknown>) =>
      request<any>(`/nav/${id}/reject`, { method: 'POST', body: JSON.stringify(body) }),
    publish: (id: string) => request<any>(`/nav/${id}/publish`, { method: 'POST', body: '{}' })
  },
  unitPrices: {
    list: (params?: { fund_id?: string; from?: string; to?: string }) => {
      const qs = new URLSearchParams();
      if (params?.fund_id) qs.set('fund_id', params.fund_id);
      if (params?.from) qs.set('from', params.from);
      if (params?.to) qs.set('to', params.to);
      const q = qs.toString();
      return request<any[]>(`/unit-prices${q ? `?${q}` : ''}`);
    },
    forFund: (fundId: string, date?: string) => {
      const qs = date ? `?date=${encodeURIComponent(date)}` : '';
      return request<any>(`/funds/${fundId}/unit-price${qs}`);
    }
  },
  dashboard: {
    summary: () => request<any>('/dashboard/summary')
  },
  reports: {
    portfolioHoldings: (portfolio_id: string) =>
      request<any>(`/reports/portfolio-holdings?portfolio_id=${encodeURIComponent(portfolio_id)}`),
    fundSummary: (fund_id: string) =>
      request<any>(`/reports/fund-summary?fund_id=${encodeURIComponent(fund_id)}`),
    investorStatement: (params: { investor_id: string; from?: string; to?: string }) => {
      const qs = new URLSearchParams({ investor_id: params.investor_id });
      if (params.from) qs.set('from', params.from);
      if (params.to) qs.set('to', params.to);
      return request<any>(`/reports/investor-statement?${qs.toString()}`);
    },
    audit: (params?: { from?: string; to?: string; module?: string }) => {
      const qs = new URLSearchParams();
      if (params?.from) qs.set('from', params.from);
      if (params?.to) qs.set('to', params.to);
      if (params?.module) qs.set('module', params.module);
      const q = qs.toString();
      return request<any>(`/reports/audit${q ? `?${q}` : ''}`);
    }
  },
  notifications: {
    list: (params?: { unread_only?: boolean; limit?: number }) => {
      const qs = new URLSearchParams();
      if (params?.unread_only) qs.set('unread_only', '1');
      if (params?.limit) qs.set('limit', String(params.limit));
      const q = qs.toString();
      return request<any[]>(`/notifications${q ? `?${q}` : ''}`);
    },
    pendingCounts: () => request<any>('/notifications/pending-counts'),
    markRead: (id: string) =>
      request<any>(`/notifications/${id}/read`, { method: 'POST', body: '{}' })
  },
  integrations: {
    getConnection: () => request<any>('/integrations/connection'),
    upsertConnection: (body: Record<string, unknown>) =>
      request<any>('/integrations/connection', {
        method: 'PUT',
        body: JSON.stringify(body)
      }),
    testConnection: () =>
      request<any>('/integrations/connection/test', { method: 'POST', body: '{}' }),
    remoteAccounts: () => request<any[]>('/integrations/remote-accounts'),
    listMappings: () =>
      request<{ keys: string[]; mappings: any[] }>('/integrations/mappings'),
    upsertMapping: (body: Record<string, unknown>) =>
      request<any>('/integrations/mappings', {
        method: 'PUT',
        body: JSON.stringify(body)
      }),
    listSyncRecords: (params?: { status?: string; source_type?: string; limit?: number }) => {
      const qs = new URLSearchParams();
      if (params?.status) qs.set('status', params.status);
      if (params?.source_type) qs.set('source_type', params.source_type);
      if (params?.limit) qs.set('limit', String(params.limit));
      const q = qs.toString();
      return request<any[]>(`/integrations/sync-records${q ? `?${q}` : ''}`);
    },
    retrySync: (id: string) =>
      request<any>(`/integrations/sync-records/${id}/retry`, {
        method: 'POST',
        body: '{}'
      }),
    syncPending: (limit?: number) =>
      request<{ processed: number; records: any[] }>('/integrations/sync-pending', {
        method: 'POST',
        body: JSON.stringify(limit != null ? { limit } : {})
      })
  }
};
