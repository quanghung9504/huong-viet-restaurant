import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api, getToken, isTokenValid, setToken as saveTokenStorage, removeToken as clearTokenStorage, getCurrentUser, setCurrentUser, onUnauthorized } from '../services/api';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  role: string;
  branchId?: string | null;
  branch?: { id: string; name: string; code: string };
  isActive?: boolean;
  loyaltyPoints?: number;
  membershipTier?: string;
  createdAt?: string;
}

interface AuthContextType {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (credentials: { email: string; password: string }) => Promise<AuthUser>;
  logout: () => void;
  refreshUser: () => Promise<AuthUser | null>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => getToken());
  const [user, setUser] = useState<AuthUser | null>(() => getCurrentUser());
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Verify session with backend on initial mount
  const verifySession = useCallback(async () => {
    const storedToken = getToken();
    if (!storedToken || !isTokenValid(storedToken)) {
      clearTokenStorage();
      setUser(null);
      setToken(null);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      // Fetch fresh profile directly from backend
      const freshProfile = await api.getMe();
      if (freshProfile && freshProfile.isActive !== false) {
        setUser(freshProfile);
        setCurrentUser(freshProfile);
      } else {
        // Disabled account or invalid profile
        clearTokenStorage();
        setUser(null);
        setToken(null);
      }
    } catch {
      // Token expired, signature invalid, or server unreachable
      clearTokenStorage();
      setUser(null);
      setToken(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    verifySession();
  }, [verifySession]);

  // Synchronize React user state immediately whenever an HTTP 401 is received
  useEffect(() => {
    const handleUnauthorized = () => {
      clearTokenStorage();
      setToken(null);
      setUser(null);
    };

    const unsubscribe = onUnauthorized(handleUnauthorized);
    if (typeof window !== 'undefined') {
      window.addEventListener('auth:unauthorized', handleUnauthorized);
    }

    return () => {
      unsubscribe();
      if (typeof window !== 'undefined') {
        window.removeEventListener('auth:unauthorized', handleUnauthorized);
      }
    };
  }, []);

  const login = async (credentials: { email: string; password: string }): Promise<AuthUser> => {
    const res = await api.login(credentials);
    saveTokenStorage(res.token);
    setCurrentUser(res.user);
    setToken(res.token);
    setUser(res.user);
    return res.user;
  };

  const logout = () => {
    clearTokenStorage();
    setToken(null);
    setUser(null);
  };

  const refreshUser = async (): Promise<AuthUser | null> => {
    try {
      const freshProfile = await api.getMe();
      if (freshProfile) {
        setUser(freshProfile);
        setCurrentUser(freshProfile);
        return freshProfile;
      }
    } catch {
      logout();
    }
    return null;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!token && !!user,
        isLoading,
        login,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
