import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { api, clearToken, setToken, setUnauthorizedHandler } from "../api/client";
import {
  clearSession,
  getSession,
  isRestricted,
  providerStatusOf,
  roleOf,
  setSession,
  type Me,
  type ProviderStatus,
  type Role,
  type Session,
} from "./session";

type AuthState = {
  /** undefined = lecture initiale de sessionStorage, null = non connecté. */
  session: Session | null | undefined;
  /** undefined = GET /me en cours, null = indisponible, sinon le profil. */
  me: Me | null | undefined;
};

type AuthContextValue = {
  session: Session | null | undefined;
  /** Profil courant issu de GET /me (undefined = chargement). */
  me: Me | null | undefined;
  role: Role | null;
  /** Intervenant : "en_attente"/"refuse" tant que non validé (GET /me). */
  providerStatus: ProviderStatus | undefined;
  /** true si restricted_until est dans le futur. */
  restricted: boolean;
  /** Enregistre le jeton puis charge le profil via GET /me. */
  login: (token: string) => Promise<Me | null>;
  logout: () => Promise<void>;
  /** Recharge le profil depuis GET /me (ex. retour sur l'écran d'attente). */
  refreshMe: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const ME_RETRY_MS = 5000;
const ME_MAX_RETRIES = 3;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(() => ({
    session: getSession(),
    me: undefined,
  }));
  const retryCount = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Charge GET /me pour la session courante ; retente si réseau/5xx. */
  const fetchMe = useCallback(async (token: string): Promise<Me | null> => {
    try {
      const res = await api.get("/me");
      retryCount.current = 0;
      const me = res.data.data ?? null;
      setState((s) => (s.session?.token === token ? { ...s, me } : s));
      return me;
    } catch (err) {
      const status = (err as { status?: number }).status ?? 0;
      // 401 : le gestionnaire global a déjà purgé la session.
      // Réseau/5xx : nouvelle tentative différée, puis on abandonne.
      if (status !== 401 && retryCount.current < ME_MAX_RETRIES) {
        retryCount.current += 1;
        retryTimer.current = setTimeout(() => void fetchMe(token), ME_RETRY_MS);
      } else {
        setState((s) => (s.session?.token === token ? { ...s, me: null } : s));
      }
      return null;
    }
  }, []);

  // Au montage : session persistée → rechargement du profil depuis GET /me.
  useEffect(() => {
    const session = getSession();
    if (session) void fetchMe(session.token);
    return () => {
      if (retryTimer.current) clearTimeout(retryTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
      clearToken();
      setState({ session: null, me: null });
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = useCallback(
    async (token: string): Promise<Me | null> => {
      setToken(token);
      const session: Session = { token };
      setSession(session);
      retryCount.current = 0;
      setState({ session, me: undefined });
      return fetchMe(token);
    },
    [fetchMe],
  );

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // Déconnexion locale même si l'API est injoignable
    } finally {
      clearSession();
      clearToken();
      if (retryTimer.current) clearTimeout(retryTimer.current);
      setState({ session: null, me: null });
    }
  }, []);

  const refreshMe = useCallback(async () => {
    const session = getSession();
    if (!session) return;
    setState((s) => ({ ...s, me: undefined }));
    await fetchMe(session.token);
  }, [fetchMe]);

  const value = useMemo<AuthContextValue>(() => {
    const role = roleOf(state.me);
    return {
      session: state.session,
      me: state.me,
      role,
      providerStatus: providerStatusOf(state.me),
      restricted: isRestricted(state.me),
      login,
      logout,
      refreshMe,
    };
  }, [state, login, logout, refreshMe]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth doit être utilisé sous <AuthProvider>");
  return ctx;
}
