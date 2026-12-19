import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api/auth';
import { setUnauthorizedHandler, tokenStore } from '../api/client';
import { stopForLogout } from '../lib/locationSharing';

const AuthContext = createContext(null);

/** Landing route per role after login. */
export const HOME_BY_ROLE = {
  DONOR: '/donor',
  ADMIN: '/admin',
  SHELTER: '/shelter',
  VOLUNTEER: '/volunteer',
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(tokenStore.get()));

  const logout = useCallback(() => {
    stopForLogout(tokenStore.get());
    tokenStore.clear();
    setUser(null);
  }, []);

  // Restore the session from a stored token.
  useEffect(() => {
    setUnauthorizedHandler(logout);
    if (!tokenStore.get()) return;
    authApi
      .me()
      .then(setUser)
      .catch(() => logout())
      .finally(() => setLoading(false));
  }, [logout]);

  const login = useCallback(async (email, password) => {
    const { token, user: u } = await authApi.login({ email, password });
    tokenStore.set(token);
    setUser(u);
    return u;
  }, []);

  const register = useCallback(async (body) => {
    const { token, user: u } = await authApi.register(body);
    tokenStore.set(token);
    setUser(u);
    return u;
  }, []);

  const refreshUser = useCallback(async () => {
    const u = await authApi.me();
    setUser(u);
    return u;
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, logout, refreshUser, setUser }),
    [user, loading, login, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
