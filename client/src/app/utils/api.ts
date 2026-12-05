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
  }
};
