import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
} from 'react';
import type { UserProfile } from '../types/api';
import { api, ApiClient } from '../services/api';
import {
  getAuthToken,
  setAuthToken,
  getRefreshToken,
  setRefreshToken,
  setUserProfile,
  clearAuth,
} from '../services/storage';

interface AuthState {
  user: UserProfile | null;
  token: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  mt5Configured: boolean;
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  setMT5Configured: (configured: boolean) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [refreshTokenValue, setRefreshTokenValue] = useState<string | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [mt5Configured, setMT5ConfiguredState] = useState(false);

  const isAuthenticated = !!token && !!user;

  // On mount: restore session from storage
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const storedToken = await getAuthToken();
        const storedRefresh = await getRefreshToken();

        if (!storedToken) {
          return;
        }

        // Set token on API client so requests include Authorization header
        ApiClient.setToken(storedToken);

        try {
          const profile = await api.authMe();
          if (cancelled) return;

          setUser(profile);
          setToken(storedToken);
          setRefreshTokenValue(storedRefresh);
          setMT5ConfiguredState(profile.mt5_configured);
          await setUserProfile(JSON.stringify(profile));
        } catch {
          // Token expired, attempt refresh
          if (storedRefresh) {
            try {
              ApiClient.setToken(null);
              const response = await api.authRefresh(storedRefresh);
              if (cancelled) return;

              ApiClient.setToken(response.access_token);
              setToken(response.access_token);
              setRefreshTokenValue(response.refresh_token);
              setUser(response.user);
              setMT5ConfiguredState(response.user.mt5_configured);
              await setAuthToken(response.access_token);
              await setRefreshToken(response.refresh_token);
              await setUserProfile(JSON.stringify(response.user));
            } catch {
              if (!cancelled) {
                ApiClient.setToken(null);
                await clearAuth();
              }
            }
          } else {
            ApiClient.setToken(null);
            await clearAuth();
          }
        }
      } catch {
        ApiClient.setToken(null);
        await clearAuth();
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleClearAuth = useCallback(async () => {
    ApiClient.setToken(null);
    setUser(null);
    setToken(null);
    setRefreshTokenValue(null);
    setMT5ConfiguredState(false);
    await clearAuth();
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const response = await api.authLogin({ email, password });

    ApiClient.setToken(response.access_token);
    setToken(response.access_token);
    setRefreshTokenValue(response.refresh_token);
    setUser(response.user);
    setMT5ConfiguredState(response.user.mt5_configured);

    await setAuthToken(response.access_token);
    await setRefreshToken(response.refresh_token);
    await setUserProfile(JSON.stringify(response.user));
  }, []);

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const response = await api.authRegister({ name, email, password });

      ApiClient.setToken(response.access_token);
      setToken(response.access_token);
      setRefreshTokenValue(response.refresh_token);
      setUser(response.user);
      setMT5ConfiguredState(response.user.mt5_configured);

      await setAuthToken(response.access_token);
      await setRefreshToken(response.refresh_token);
      await setUserProfile(JSON.stringify(response.user));
    },
    [],
  );

  const logout = useCallback(async () => {
    await handleClearAuth();
  }, [handleClearAuth]);

  const setMT5Configured = useCallback(
    (configured: boolean) => {
      setMT5ConfiguredState(configured);
      if (user) {
        const updatedUser = { ...user, mt5_configured: configured };
        setUser(updatedUser);
        setUserProfile(JSON.stringify(updatedUser));
      }
    },
    [user],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      refreshToken: refreshTokenValue,
      isAuthenticated,
      isLoading,
      mt5Configured,
      login,
      register,
      logout,
      setMT5Configured,
    }),
    [
      user,
      token,
      refreshTokenValue,
      isAuthenticated,
      isLoading,
      mt5Configured,
      login,
      register,
      logout,
      setMT5Configured,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
