import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';

export const STAFF_TOKEN_KEY = 'smartmart_staff_token';
export const STAFF_USER_KEY = 'smartmart_staff_user';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const cached = localStorage.getItem(STAFF_USER_KEY);
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(Boolean(localStorage.getItem(STAFF_TOKEN_KEY)));

  const refreshProfile = useCallback(async () => {
    const token = localStorage.getItem(STAFF_TOKEN_KEY);
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const res = await api.get('/auth/me');
      const profile = res.data.data;
      setUser(profile);
      localStorage.setItem(STAFF_USER_KEY, JSON.stringify(profile));
    } catch {
      localStorage.removeItem(STAFF_TOKEN_KEY);
      localStorage.removeItem(STAFF_USER_KEY);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const login = useCallback(async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    const { token, user: profile } = res.data.data;
    localStorage.setItem(STAFF_TOKEN_KEY, token);
    localStorage.setItem(STAFF_USER_KEY, JSON.stringify(profile));
    setUser(profile);
    return profile;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore network errors on logout
    }
    localStorage.removeItem(STAFF_TOKEN_KEY);
    localStorage.removeItem(STAFF_USER_KEY);
    setUser(null);
  }, []);

  const hasPermission = useCallback(
    (perm) => {
      if (!user) return false;
      if (user.role === 'SUPER_ADMIN') return true;
      if (!perm) return true;
      if (Array.isArray(perm)) {
        return perm.some((p) => user.permissions?.includes(p) || user.role === p);
      }
      return user.permissions?.includes(perm) || user.role === perm;
    },
    [user]
  );

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, hasPermission, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
