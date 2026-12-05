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
    me: () => request<any>('/auth/me')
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
    get: (id: string) => request<any>(`/journals/${id}`)
  },
  accounting: {
    listDefaults: () => request<any[]>('/accounting/defaults'),
    upsertDefault: (body: Record<string, unknown>) =>
      request<any>('/accounting/defaults', { method: 'PUT', body: JSON.stringify(body) })
  }
};
