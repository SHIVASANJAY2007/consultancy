import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const cached = localStorage.getItem('smartmart_staff_user');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('smartmart_staff_token')));

  const refreshProfile = useCallback(async () => {
    const token = localStorage.getItem('smartmart_staff_token');
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const res = await api.get('/auth/me');
      setUser(res.data.data);
      localStorage.setItem('smartmart_staff_user', JSON.stringify(res.data.data));
    } catch {
      localStorage.removeItem('smartmart_staff_token');
      localStorage.removeItem('smartmart_staff_user');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    const { token, user: profile } = res.data.data;
    localStorage.setItem('smartmart_staff_token', token);
    localStorage.setItem('smartmart_staff_user', JSON.stringify(profile));
    setUser(profile);
    return profile;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore network errors on logout
    }
    localStorage.removeItem('smartmart_staff_token');
    localStorage.removeItem('smartmart_staff_user');
    setUser(null);
  };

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
