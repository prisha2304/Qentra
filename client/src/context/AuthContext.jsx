import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import api from '../api/axios';
import { AuthContext } from './authContextValue';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const inFlightMeRef = useRef(null);

  const fetchCurrentUser = useCallback(async () => {
    if (inFlightMeRef.current) {
      return inFlightMeRef.current;
    }

    const request = api
      .get('/auth/me', { withCredentials: true })
      .then(({ data }) => {
        setUser(data.user);
        return data.user;
      })
      .catch(() => {
        setUser(null);
        return null;
      })
      .finally(() => {
        setLoading(false);
        inFlightMeRef.current = null;
      });

    inFlightMeRef.current = request;
    return request;
  }, []);

  useEffect(() => {
    fetchCurrentUser();
  }, [fetchCurrentUser]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
    };
    window.addEventListener('qentra:unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('qentra:unauthorized', handleUnauthorized);
    };
  }, []);

  const login = useCallback(async (credentials) => {
    const { data } = await api.post('/auth/login', credentials, {
      withCredentials: true,
    });
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    const { data } = await api.post('/auth/register', payload, {
      withCredentials: true,
    });
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout', {}, { withCredentials: true });
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
      fetchCurrentUser,
    }),
    [user, loading, login, register, logout, fetchCurrentUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
