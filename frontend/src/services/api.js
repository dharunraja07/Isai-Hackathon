import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'artisan_erp_token';
export const USER_STORAGE_KEY = 'artisan_erp_user';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY) || sessionStorage.getItem(TOKEN_STORAGE_KEY);
}

export function getStoredUser() {
  try {
    const raw =
      localStorage.getItem(USER_STORAGE_KEY) || sessionStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredUser(user, rememberMe = true) {
  if (!user) return;
  const serialized = JSON.stringify(user);
  localStorage.removeItem(USER_STORAGE_KEY);
  sessionStorage.removeItem(USER_STORAGE_KEY);
  if (rememberMe && localStorage.getItem(TOKEN_STORAGE_KEY)) {
    localStorage.setItem(USER_STORAGE_KEY, serialized);
  } else if (sessionStorage.getItem(TOKEN_STORAGE_KEY)) {
    sessionStorage.setItem(USER_STORAGE_KEY, serialized);
  } else if (rememberMe) {
    localStorage.setItem(USER_STORAGE_KEY, serialized);
  } else {
    sessionStorage.setItem(USER_STORAGE_KEY, serialized);
  }
}

export function clearStoredToken() {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(USER_STORAGE_KEY);
  sessionStorage.removeItem(USER_STORAGE_KEY);
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config) => {
    const token = getStoredToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const requestUrl = error.config?.url || '';
    const isAuthAttempt =
      requestUrl.includes('/auth/login') || requestUrl.includes('/auth/register');

    if (error.response?.status === 401 && !isAuthAttempt) {
      clearStoredToken();
      window.dispatchEvent(new Event('artisan-erp:unauthorized'));
    }

    return Promise.reject(error);
  }
);

export default api;
