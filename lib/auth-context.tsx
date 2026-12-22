"use client";

import { createContext, useContext, useEffect, useState, ReactNode, useCallback, useRef } from "react";
import { api, User, setToken, clearToken, getToken } from "./api";

type AuthState = "loading" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  state: AuthState;
  user: User | null;
  onboardingComplete: boolean;
  login: (email: string, password: string) => Promise<{ redirectTo: string }>;
  register: (email: string, password: string, name?: string) => Promise<{ redirectTo: string }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [onboardingComplete, setOnboardingComplete] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refreshUser = useCallback(async (): Promise<boolean> => {
    if (!getToken()) {
      if (mountedRef.current) {
        setState("unauthenticated");
        setUser(null);
        setOnboardingComplete(false);
      }
      return false;
    }
    try {
      const u = await api.auth.me();
      if (!mountedRef.current) return false;
      setUser(u);
      setState("authenticated");
      let requiredComplete = false;
      try {
        const ob = await api.onboarding.get();
        requiredComplete = !!ob.pay_frequency && !!ob.monthly_income_range && !!ob.payday_range;
      } catch {
        requiredComplete = false;
      }
      if (mountedRef.current) setOnboardingComplete(requiredComplete);
      return requiredComplete;
    } catch {
      if (!mountedRef.current) return false;
      clearToken();
      setUser(null);
      setOnboardingComplete(false);
      setState("unauthenticated");
      return false;
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void refreshUser();
    });
    return () => {
      active = false;
    };
  }, [refreshUser]);

  const login = async (email: string, password: string) => {
    const { access_token } = await api.auth.login(email, password);
    setToken(access_token);
    const complete = await refreshUser();
    return { redirectTo: complete ? "/dashboard" : "/onboarding" };
  };

  const register = async (email: string, password: string, name?: string) => {
    // The registration API already issues the first access/refresh token pair.
    // Reuse that session instead of immediately creating a second login session.
    await api.auth.register(email, password, name);
    const complete = await refreshUser();
    return { redirectTo: complete ? "/dashboard" : "/onboarding" };
  };

  const logout = async () => {
    await api.auth.logout();
    setUser(null);
    setOnboardingComplete(false);
    setState("unauthenticated");
  };

  return (
    <AuthContext.Provider value={{ state, user, onboardingComplete, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}