import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { api, clearToken, setToken, setUnauthorizedHandler } from "../api/client";
import {
  clearSession,
  getSession,
  resolveProviderStatus,
  roleOf,
  setSession,
  type Role,
  type Session,
  type SessionUser,
} from "./session";

type AuthState = {
  /** undefined = vérification initiale, null = non connecté. */
  session: Session | null | undefined;
  role: Role | null;
  /** Intervenant : "en_attente" tant que son profil n'est pas validé. */
  providerStatus: Session["providerStatus"] | undefined;
};

type AuthContextValue = AuthState & {
  /** Enregistre le jeton + l'utilisateur après le 2e temps du login. */
  login: (token: string, user: SessionUser) => Promise<void>;
  logout: () => Promise<void>;
  refreshProviderStatus: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(() => {
    const session = getSession();
    return { session, role: roleOf(session), providerStatus: session?.providerStatus };
  });

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
      clearToken();
      setState({ session: null, role: null, providerStatus: undefined });
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = useCallback(async (token: string, user: SessionUser) => {
    setToken(token);
    const session: Session = { token, user };
    setSession(session);
    setState({ session, role: roleOf(session), providerStatus: undefined });
    if (roleOf(session) === "intervenant") {
      const providerStatus = await resolveProviderStatus(session);
      setState((s) => (s.session ? { ...s, providerStatus } : s));
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // Déconnexion locale même si l'API est injoignable
    } finally {
      clearSession();
      clearToken();
      setState({ session: null, role: null, providerStatus: undefined });
    }
  }, []);

  const refreshProviderStatus = useCallback(async () => {
    const session = getSession();
    if (!session || roleOf(session) !== "intervenant") return;
    const providerStatus = await resolveProviderStatus(session);
    setState((s) => (s.session ? { ...s, providerStatus } : s));
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, login, logout, refreshProviderStatus }),
    [state, login, logout, refreshProviderStatus]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth doit être utilisé sous <AuthProvider>");
  return ctx;
}
