import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { shopApi } from '../services/shopApi';

export const CUSTOMER_TOKEN_KEY = 'smartmart_customer_token';
export const CUSTOMER_PROFILE_KEY = 'smartmart_customer_profile';

const CustomerAuthContext = createContext(null);

export function CustomerAuthProvider({ children }) {
  const [customer, setCustomer] = useState(() => {
    try {
      const cached = localStorage.getItem(CUSTOMER_PROFILE_KEY);
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(Boolean(localStorage.getItem(CUSTOMER_TOKEN_KEY)));

  const refreshCustomer = useCallback(async () => {
    const token = localStorage.getItem(CUSTOMER_TOKEN_KEY);
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const res = await shopApi.get('/storefront/me');
      const profile = res.data.data;
      setCustomer(profile);
      localStorage.setItem(CUSTOMER_PROFILE_KEY, JSON.stringify(profile));
    } catch {
      localStorage.removeItem(CUSTOMER_TOKEN_KEY);
      localStorage.removeItem(CUSTOMER_PROFILE_KEY);
      setCustomer(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshCustomer();
  }, [refreshCustomer]);

  const login = useCallback(async (phoneOrEmail, password) => {
    const res = await shopApi.post('/storefront/login', { phoneOrEmail, password });
    const { token, customer: profile } = res.data.data;
    localStorage.setItem(CUSTOMER_TOKEN_KEY, token);
    localStorage.setItem(CUSTOMER_PROFILE_KEY, JSON.stringify(profile));
    setCustomer(profile);
    return profile;
  }, []);

  const register = useCallback(async (payload) => {
    const res = await shopApi.post('/storefront/register', payload);
    const { token, customer: profile } = res.data.data;
    localStorage.setItem(CUSTOMER_TOKEN_KEY, token);
    localStorage.setItem(CUSTOMER_PROFILE_KEY, JSON.stringify(profile));
    setCustomer(profile);
    return profile;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(CUSTOMER_TOKEN_KEY);
    localStorage.removeItem(CUSTOMER_PROFILE_KEY);
    setCustomer(null);
  }, []);

  const updateCustomer = useCallback((updater) => {
    setCustomer((prev) => {
      const nextProfile = typeof updater === 'function' ? updater(prev) : updater;
      if (nextProfile) {
        localStorage.setItem(CUSTOMER_PROFILE_KEY, JSON.stringify(nextProfile));
      } else {
        localStorage.removeItem(CUSTOMER_PROFILE_KEY);
      }
      return nextProfile;
    });
  }, []);

  return (
    <CustomerAuthContext.Provider
      value={{
        customer,
        loading,
        login,
        register,
        logout,
        refreshCustomer,
        updateCustomer,
      }}
    >
      {children}
    </CustomerAuthContext.Provider>
  );
}

export function useCustomerAuth() {
  const ctx = useContext(CustomerAuthContext);
  if (!ctx) throw new Error('useCustomerAuth must be used inside CustomerAuthProvider');
  return ctx;
}
