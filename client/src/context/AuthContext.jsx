import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api/auth';
import { TOKEN_KEY, setUnauthorizedHandler, tokenStore } from '../api/client';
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

  // One browser profile holds one session. If another tab logs in as someone else (or logs out),
  // this tab follows at once instead of showing one role's page with another role's token.
  // To test Donor, NGO, Volunteer and Admin side by side, use separate browser profiles or private windows.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== TOKEN_KEY && e.key !== null) return;
      if (!tokenStore.get()) {
        setUser(null);
        return;
      }
      authApi
        .me()
        .then((u) => {
          setUser((prev) => {
            if (prev && (prev.id || prev._id) !== (u.id || u._id)) window.location.assign(HOME_BY_ROLE[u.role]);
            return u;
          });
        })
        .catch(() => setUser(null));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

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
