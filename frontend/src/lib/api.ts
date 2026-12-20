import axios from 'axios';
import { supabase } from './supabase';
import { devLog } from './devLog';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(async (config) => {
  if (config.data instanceof FormData && config.headers) {
    delete config.headers['Content-Type'];
  }
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status ?? 0;
    const method = (error?.config?.method || 'GET').toUpperCase();
    const url = error?.config?.url || '';
    const detail = error?.response?.data?.detail || error?.message || 'Request failed';
    // Avoid spamming terminal logs during the brief window while the local backend boots
    const isInitialBootNetworkError = status === 0 && typeof performance !== 'undefined' && performance.now() < 6000;
    if (!isInitialBootNetworkError) {
      devLog(status >= 500 || status === 0 ? 'error' : 'warn', `api:${status} ${method} ${url}`, String(detail));
    }
    return Promise.reject(error);
  },
);
