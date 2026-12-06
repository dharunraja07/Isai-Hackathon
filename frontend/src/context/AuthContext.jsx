import { useCallback, useEffect, useState } from 'react';
import { AuthContext } from '../hooks/useAuth';
import api, { TOKEN_STORAGE_KEY } from '../services/api';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)));

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!storedToken) {
      setUser(null);
      setToken(null);
      setLoading(false);
      return null;
    }

    setLoading(true);
    try {
      const response = await api.get('/auth/me');
      const fetchedUser = response.data?.data?.user || null;
      setUser(fetchedUser);
      setToken(storedToken);
      return fetchedUser;
    } catch {
      logout();
      return null;
    } finally {
      setLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!storedToken) {
      return;
    }

    let isMounted = true;
    api
      .get('/auth/me')
      .then((response) => {
        if (!isMounted) return;
        setUser(response.data?.data?.user || null);
        setToken(storedToken);
      })
      .catch(() => {
        if (!isMounted) return;
        logout();
      })
      .finally(() => {
        if (isMounted) {
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [logout]);

  useEffect(() => {
    const handleUnauthorized = () => {
      logout();
    };
    window.addEventListener('artisan-erp:unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('artisan-erp:unauthorized', handleUnauthorized);
    };
  }, [logout]);

  async function login(credentials) {
    const response = await api.post('/auth/login', credentials);
    const { token: newToken, user: loggedInUser } = response.data.data;
    localStorage.setItem(TOKEN_STORAGE_KEY, newToken);
    setToken(newToken);
    setUser(loggedInUser);
    return loggedInUser;
  }

  async function register(payload) {
    const response = await api.post('/auth/register', payload);
    const { token: newToken, user: registeredUser, pendingApproval } = response.data.data || {};
    if (newToken) {
      localStorage.setItem(TOKEN_STORAGE_KEY, newToken);
      setToken(newToken);
      setUser(registeredUser);
    }
    return {
      user: registeredUser,
      pendingApproval: Boolean(pendingApproval || !newToken),
      message: response.data?.message || '',
    };
  }

  const value = {
    user,
    token,
    loading,
    isAuthenticated: Boolean(user && token),
    login,
    register,
    logout,
    refreshUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
