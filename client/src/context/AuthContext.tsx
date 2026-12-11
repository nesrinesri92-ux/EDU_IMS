import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from "react";
import { apiFetch } from "../lib/api";
import type { UserProfile } from "../types";

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  logoutReason: string | null;
  login: (username: string, password: string) => Promise<void>;
  logout: (reason?: string) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [autoLogoutMinutes, setAutoLogoutMinutes] = useState(15);
  const [logoutReason, setLogoutReason] = useState<string | null>(null);

  const loadSession = useCallback(async () => {
    try {
      const data = await apiFetch<{ user: UserProfile; autoLogoutMinutes: number }>("/api/auth/me");
      setUser(data.user);
      setAutoLogoutMinutes(data.autoLogoutMinutes);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      setLogoutReason("Your session expired. Please sign in again.");
    };
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, []);

  const logout = useCallback(async (reason?: string) => {
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
    setLogoutReason(reason ?? null);
  }, []);

  const login = async (username: string, password: string) => {
    const data = await apiFetch<{ user: UserProfile }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    setLogoutReason(null);
    setUser(data.user);
  };

  useEffect(() => {
    if (!user) return;
    const ms = autoLogoutMinutes * 60 * 1000;
    let timer = window.setTimeout(() => {
      logout(`Signed out automatically after ${autoLogoutMinutes} minutes of inactivity.`);
    }, ms);

    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        logout(`Signed out automatically after ${autoLogoutMinutes} minutes of inactivity.`);
      }, ms);
    };

    const events = ["mousemove", "keydown", "click", "scroll"];
    events.forEach((ev) => window.addEventListener(ev, resetTimer));
    return () => {
      window.clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [user, autoLogoutMinutes, logout]);

  return (
    <AuthContext.Provider value={{ user, loading, logoutReason, login, logout, refreshUser: loadSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}