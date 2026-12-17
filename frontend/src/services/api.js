import axios from 'axios';
import { mockApiAdapter } from './mockBackend.js';
import { IS_SUPABASE_ENABLED } from './supabaseClient.js';
import { supabaseApiAdapter } from './supabaseAdapter.js';

export const IS_BACKEND_DISCONNECTED = import.meta.env.VITE_ENABLE_BACKEND !== 'true';
export const BACKEND_MODE = import.meta.env.VITE_ENABLE_BACKEND === 'true'
  ? 'express'
  : IS_SUPABASE_ENABLED
  ? 'supabase'
  : 'standalone';

const baseURL = import.meta.env.VITE_API_URL || '/api';

const selectedAdapter =
  BACKEND_MODE === 'express'
    ? undefined
    : BACKEND_MODE === 'supabase'
    ? supabaseApiAdapter
    : mockApiAdapter;

export const api = axios.create({
  baseURL,
  headers: { 'Content-Type': 'application/json' },
  adapter: selectedAdapter,
});

export const NOTIFICATIONS_UPDATED_EVENT = 'grozify:notifications-updated';

export function emitNotificationsUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
  }
}

function isMutatingMethod(method) {
  return ['post', 'put', 'patch', 'delete'].includes(String(method || '').toLowerCase());
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('smartmart_staff_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    if (isMutatingMethod(response.config?.method)) {
      emitNotificationsUpdated();
    }
    return response;
  },
  (error) => {
    if (error.response?.status === 401 && !error.config?.url?.includes('/auth/login')) {
      localStorage.removeItem('smartmart_staff_token');
      localStorage.removeItem('smartmart_staff_user');
      if (!window.location.pathname.startsWith('/shop') && window.location.pathname !== '/' && window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export const shopApi = axios.create({
  baseURL,
  headers: { 'Content-Type': 'application/json' },
  adapter: selectedAdapter,
});

shopApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('smartmart_customer_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

shopApi.interceptors.response.use((response) => {
  if (isMutatingMethod(response.config?.method)) {
    emitNotificationsUpdated();
  }
  return response;
});

export function getErrorMessage(err, fallback = 'Something went wrong') {
  const status = err?.response?.status;
  const data = err?.response?.data;
  if (data?.errors && Array.isArray(data.errors) && data.errors.length > 0) {
    return data.errors.map((e) => `${e.field ? `${e.field}: ` : ''}${e.message}`).join(' | ');
  }
  if (data && typeof data === 'object' && data.message) {
    return data.message;
  }
  if (status === 500) {
    return 'Backend API server is unreachable or encountered a server error (HTTP 500). Please ensure PostgreSQL and "npm run dev:server" are running.';
  }
  return err?.message || fallback;
}
