import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from 'react';
import { api } from '../utils/api';
import { storage } from '../utils/storage';

export type AuthUser = {
  id: string;
  organisation_id?: string;
  username: string;
  full_name: string;
  role: string;
  email?: string;
  department?: string;
  permissions?: string[];
  organisation?: any;
};

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  isAuthenticated: boolean;
  permissions: string[];
  organisation: any | null;
  login: (username: string, password: string) => Promise<AuthUser>;
  logout: () => void;
  setUser: (user: AuthUser) => void;
  can: (...codes: string[]) => boolean;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUserState] = useState<AuthUser | null>(() => storage.getUser<AuthUser>());
  const [token, setToken] = useState<string | null>(() => storage.getToken());
  const [permissions, setPermissions] = useState<string[]>(
    () => storage.getUser<AuthUser>()?.permissions || []
  );
  const [organisation, setOrganisation] = useState<any | null>(
    () => storage.getUser<AuthUser>()?.organisation || null
  );
  const [loading, setLoading] = useState(true);

  const applySession = useCallback(
    (next: {
      user: AuthUser;
      token?: string;
      permissions?: string[];
      organisation?: any;
    }) => {
      const merged: AuthUser = {
        ...next.user,
        permissions: next.permissions || next.user.permissions || [],
        organisation: next.organisation ?? next.user.organisation
      };
      if (next.token) {
        storage.setToken(next.token);
        setToken(next.token);
      }
      storage.setUser(merged);
      setUserState(merged);
      setPermissions(merged.permissions || []);
      setOrganisation(merged.organisation || null);
      return merged;
    },
    []
  );

  const refreshSession = useCallback(async () => {
    if (!storage.getToken()) {
      setLoading(false);
      return;
    }
    try {
      const me = await api.auth.me();
      applySession({
        user: me,
        permissions: me.permissions,
        organisation: me.organisation
      });
    } catch {
      storage.clearAuth();
      setToken(null);
      setUserState(null);
      setPermissions([]);
      setOrganisation(null);
    } finally {
      setLoading(false);
    }
  }, [applySession]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const login = useCallback(
    async (username: string, password: string) => {
      const result = await api.auth.login(username, password);
      return applySession({
        user: { ...result.user, organisation: result.organisation },
        token: result.token,
        permissions: result.permissions,
        organisation: result.organisation
      });
    },
    [applySession]
  );

  const logout = useCallback(() => {
    storage.clearAuth();
    setToken(null);
    setUserState(null);
    setPermissions([]);
    setOrganisation(null);
  }, []);

  const setUser = useCallback((next: AuthUser) => {
    storage.setUser(next);
    setUserState(next);
    setPermissions(next.permissions || []);
    setOrganisation(next.organisation || null);
  }, []);

  const can = useCallback(
    (...codes: string[]) => {
      if (!codes.length) return true;
      if (user?.role === 'system_admin') return true;
      return codes.some((c) => permissions.includes(c));
    },
    [user?.role, permissions]
  );

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      isAuthenticated: !!token && !!user,
      permissions,
      organisation,
      login,
      logout,
      setUser,
      can,
      refreshSession
    }),
    [
      user,
      token,
      loading,
      permissions,
      organisation,
      login,
      logout,
      setUser,
      can,
      refreshSession
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
