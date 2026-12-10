import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import api from '../api/axios';
import { AuthContext } from './authContextValue';

const AUTH_USER_MARKER_KEY = 'qentra:authUserId';

const syncAuthMarker = (userObj) => {
  try {
    if (userObj?._id || userObj?.id) {
      localStorage.setItem(AUTH_USER_MARKER_KEY, String(userObj._id || userObj.id));
    } else {
      localStorage.removeItem(AUTH_USER_MARKER_KEY);
    }
  } catch {
    // ignore storage errors
  }
};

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
        syncAuthMarker(data.user);
        return data.user;
      })
      .catch(() => {
        setUser(null);
        syncAuthMarker(null);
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
      syncAuthMarker(null);
    };
    const handleStorageChange = (e) => {
      if (e.key === AUTH_USER_MARKER_KEY) {
        fetchCurrentUser();
      }
    };
    const handleWindowFocus = () => {
      try {
        const marker = localStorage.getItem(AUTH_USER_MARKER_KEY) || null;
        const currentId = user ? String(user._id || user.id) : null;
        if (marker !== currentId) {
          fetchCurrentUser();
        }
      } catch {
        // ignore
      }
    };
    window.addEventListener('qentra:unauthorized', handleUnauthorized);
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('focus', handleWindowFocus);
    return () => {
      window.removeEventListener('qentra:unauthorized', handleUnauthorized);
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [fetchCurrentUser, user]);

  const login = useCallback(async (credentials) => {
    const { data } = await api.post('/auth/login', credentials, {
      withCredentials: true,
    });
    setUser(data.user);
    syncAuthMarker(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    const { data } = await api.post('/auth/register', payload, {
      withCredentials: true,
    });
    setUser(data.user);
    syncAuthMarker(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout', {}, { withCredentials: true });
    } finally {
      setUser(null);
      syncAuthMarker(null);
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
