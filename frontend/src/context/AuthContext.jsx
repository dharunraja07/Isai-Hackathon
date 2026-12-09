import { useCallback, useEffect, useState } from 'react';
import { AuthContext } from '../hooks/useAuth';
import api, { TOKEN_STORAGE_KEY, clearStoredToken, getStoredToken } from '../services/api';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => getStoredToken());
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()));

  const logout = useCallback(() => {
    clearStoredToken();
    setToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const storedToken = getStoredToken();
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
    const storedToken = getStoredToken();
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

  async function login({ rememberMe = true, ...credentials }) {
    const response = await api.post('/auth/login', credentials);
    const { token: newToken, user: loggedInUser } = response.data.data;
    clearStoredToken();
    if (rememberMe) {
      localStorage.setItem(TOKEN_STORAGE_KEY, newToken);
    } else {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, newToken);
    }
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

  const updateUser = useCallback((updatedUser) => {
    setUser(updatedUser);
  }, []);

  const value = {
    user,
    token,
    loading,
    isAuthenticated: Boolean(user && token),
    login,
    register,
    logout,
    refreshUser,
    updateUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
