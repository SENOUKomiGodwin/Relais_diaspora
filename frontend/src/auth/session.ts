import type { components } from "../api/schema";
import { api } from "../api/client";

/** Utilisateur courant : forme publique du contrat + statut de validation exposé plus tard. */
export type SessionUser = components["schemas"]["PublicUser"] & {
  /** Renseigné si l'API l'expose un jour (aucun endpoint ne le fait en F1). */
  validation_status?: "en_attente" | "valide" | "refuse";
};

export type Session = {
  token: string;
  user: SessionUser;
  /** Statut de validation de l'intervenant, sonde via GET /requests (403 = non validé). */
  providerStatus?: "valide" | "en_attente" | "refuse" | "inconnu";
};

const SESSION_KEY = "rd_session";
let memorySession: Session | null = null;

export function getSession(): Session | null {
  if (memorySession) return memorySession;
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    memorySession = raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    memorySession = null;
  }
  return memorySession;
}

export function setSession(session: Session): void {
  memorySession = session;
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // sessionStorage indisponible : session en mémoire seulement
  }
}

export function clearSession(): void {
  memorySession = null;
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // noop
  }
}

export type Role = "client" | "intervenant" | "responsable" | "admin";

export function roleOf(session: Session | null): Role | null {
  const role = session?.user.role;
  return role === "client" || role === "intervenant" || role === "responsable" || role === "admin"
    ? role
    : null;
}

/**
 * Détermine si un intervenant est validé. Le contrat n'expose pas
 * `validation_status` (voir rapport F1) : on sonde `GET /requests`,
 * qui répond 403 tant que le profil n'est pas validé.
 */
export async function resolveProviderStatus(session: Session): Promise<Session["providerStatus"]> {
  if (session.providerStatus && session.providerStatus !== "inconnu") {
    return session.providerStatus;
  }
  if (session.user.validation_status) {
    return session.user.validation_status === "valide" ? "valide" : "en_attente";
  }
  try {
    await api.get("/requests");
    session.providerStatus = "valide";
  } catch (err) {
    const status = (err as { status?: number }).status;
    session.providerStatus = status === 403 ? "en_attente" : "inconnu";
  }
  setSession(session);
  return session.providerStatus;
}

/** Route d'accueil selon le rôle. */
export function homeForRole(role: Role | null): string {
  switch (role) {
    case "intervenant":
      return "/accueil";
    case "responsable":
    case "admin":
      return "/responsable";
    default:
      return "/accueil";
  }
}

// --- Gardes de routes (fonctions pures, testées sans DOM) --------------------

export type AuthSnapshot = {
  /** undefined = session en cours de lecture, null = non connecté. */
  session: Session | null | undefined;
  role: Role | null;
  providerStatus?: Session["providerStatus"];
};

export type GuardDecision =
  | { kind: "loading" }
  | { kind: "allow" }
  | { kind: "redirect"; to: string };

const LOGIN_ROUTE = "/connexion";
const PENDING_ROUTE = "/compte-en-attente";
const FORBIDDEN_ROUTE = "/403";

function sessionGate(s: AuthSnapshot): GuardDecision | null {
  if (s.session === undefined) return { kind: "loading" };
  if (s.session === null) return { kind: "redirect", to: LOGIN_ROUTE };
  if (s.role === "intervenant" && s.providerStatus === "en_attente") {
    return { kind: "redirect", to: PENDING_ROUTE };
  }
  return null;
}

/** RequireAuth : session requise + intervenant non validé → écran dédié. */
export function requireAuthDecision(s: AuthSnapshot): GuardDecision {
  return sessionGate(s) ?? { kind: "allow" };
}

/** RequireRole : session + rôle autorisé (l'intervenant doit être validé). */
export function requireRoleDecision(s: AuthSnapshot, roles?: Role[]): GuardDecision {
  const gate = sessionGate(s);
  if (gate) return gate;
  if (roles && (!s.role || !roles.includes(s.role))) {
    return { kind: "redirect", to: FORBIDDEN_ROUTE };
  }
  return { kind: "allow" };
}

/** RedirectIfAuthed : pages publiques — un connecté part vers son accueil. */
export function redirectIfAuthedDecision(s: AuthSnapshot): GuardDecision {
  const gate = sessionGate(s);
  if (gate?.kind === "loading") return gate;
  if (gate?.kind === "redirect" && gate.to === LOGIN_ROUTE) return { kind: "allow" };
  // Connecté : intervenant en attente → écran dédié, sinon accueil du rôle.
  if (s.session !== null && s.session !== undefined) {
    if (gate?.kind === "redirect") return gate;
    return { kind: "redirect", to: homeForRole(s.role) };
  }
  return { kind: "allow" };
}
