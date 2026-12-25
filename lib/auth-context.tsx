"use client";

import { createContext, useContext, useEffect, useState, ReactNode, useCallback, useRef } from "react";
import { clearConversation } from "./assistant";
import { api, ApiError, User, setToken, clearToken, getToken } from "./api";

/** "unavailable": the session may be fine, but the server could not be reached. */
type AuthState = "loading" | "authenticated" | "unauthenticated" | "unavailable";

interface AuthContextValue {
  state: AuthState;
  user: User | null;
  /** Why nobody is signed in. null: there was no session. */
  ended: "expired" | "signed_out" | null;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name?: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [ended, setEnded] = useState<AuthContextValue["ended"]>(null);
  // Only the newest check counts: an older one may be about another account.
  const latest = useRef(0);

  const leave = useCallback((why: AuthContextValue["ended"]) => {
    latest.current++;
    clearConversation();
    setUser(null);
    setEnded(why);
    setState("unauthenticated");
  }, []);

  const refreshUser = useCallback(async () => {
    if (!getToken()) return leave(null);
    const turn = ++latest.current;
    try {
      const found = await api.auth.me();
      if (turn !== latest.current) return;
      setUser(found);
      setEnded(null);
      setState("authenticated");
    } catch (error) {
      if (turn !== latest.current) return;
      if (!(error instanceof ApiError) || error.status === 429 || error.status >= 500) return setState("unavailable");
      clearToken();
      leave("expired");
    }
  }, [leave]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void refreshUser();
    });
    // Another tab signed out, signed in or changed the account. Its events carry
    // the storage; the ones api.ts sends within this tab do not.
    const follow = (event: StorageEvent) => {
      if (event.storageArea === localStorage && (event.key === "arqau_token" || event.key === null)) void refreshUser();
    };
    window.addEventListener("storage", follow);
    return () => {
      active = false;
      latest.current++;
      window.removeEventListener("storage", follow);
    };
  }, [refreshUser]);

  const login = async (email: string, password: string) => {
    const { access_token } = await api.auth.login(email, password);
    setToken(access_token);
    await refreshUser();
  };

  const register = async (email: string, password: string, name?: string) => {
    // The registration API already issues the first access/refresh token pair.
    // Reuse that session instead of immediately creating a second login session.
    await api.auth.register(email, password, name);
    await refreshUser();
  };

  const logout = async () => {
    clearConversation();
    await api.auth.logout();
    leave("signed_out");
  };

  return (
    <AuthContext.Provider value={{ state, user, ended, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
