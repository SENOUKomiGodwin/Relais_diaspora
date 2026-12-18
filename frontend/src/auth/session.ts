import type { components } from "../api/schema";

/**
 * Session et profil de l'utilisateur courant.
 *
 * - `Session` = le jeton SEUL, conservé en sessionStorage (jamais
 *   localStorage). Aucune donnée de profil n'y est écrite : le profil
 *   est rechargé depuis `GET /me` à chaque chargement de page.
 * - `Me` = schéma `Me` du contrat (GET /me) : pseudo, role, status,
 *   validation_status, kind, chat_policy_accepted, restricted_until.
 *   Ni e-mail ni téléphone.
 */
export type Me = components["schemas"]["Me"];

export type Session = {
  token: string;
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

/** Rôle depuis le profil `GET /me` (null tant que le profil n'est pas chargé). */
export function roleOf(me: Me | null | undefined): Role | null {
  const role = me?.role;
  return role === "client" || role === "intervenant" || role === "responsable" || role === "admin"
    ? role
    : null;
}

export type ProviderStatus = "valide" | "en_attente" | "refuse" | "inconnu";

/**
 * Statut de validation d'un intervenant, lu dans `GET /me`
 * (`validation_status` du profil provider). null pour les autres rôles.
 */
export function providerStatusOf(me: Me | null | undefined): ProviderStatus | undefined {
  if (me?.role !== "intervenant") return undefined;
  switch (me.validation_status) {
    case "valide":
      return "valide";
    case "refuse":
      return "refuse";
    default:
      return "en_attente";
  }
}

/** `restricted_until` dans le futur → compte restreint (bandeau dédié). */
export function isRestricted(me: Me | null | undefined, now: Date = new Date()): boolean {
  if (!me?.restricted_until) return false;
  const until = new Date(me.restricted_until);
  return !Number.isNaN(until.getTime()) && until.getTime() > now.getTime();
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
  providerStatus?: ProviderStatus;
  /** true tant que GET /me n'a pas encore répondu pour cette session. */
  mePending?: boolean;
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
  // Le profil /me conditionne rôle et statut de validation :
  // on attend sa réponse avant toute décision.
  if (s.mePending) return { kind: "loading" };
  if (
    s.role === "intervenant" &&
    (s.providerStatus === "en_attente" || s.providerStatus === "refuse")
  ) {
    return { kind: "redirect", to: PENDING_ROUTE };
  }
  return null;
}

/** RequireAuth : session requise + intervenant non validé → écran dédié. */
export function requireAuthDecision(s: AuthSnapshot): GuardDecision {
  return sessionGate(s) ?? { kind: "allow" };
}

/** RequireSession : session requise SANS la redirection « en attente » —
 *  utilisée par l'écran /compte-en-attente lui-même. */
export function requireSessionDecision(s: AuthSnapshot): GuardDecision {
  if (s.session === undefined) return { kind: "loading" };
  if (s.session === null) return { kind: "redirect", to: LOGIN_ROUTE };
  if (s.mePending) return { kind: "loading" };
  return { kind: "allow" };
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
  // Connecté : intervenant non validé → écran dédié, sinon accueil du rôle.
  if (s.session !== null && s.session !== undefined) {
    if (gate?.kind === "redirect") return gate;
    return { kind: "redirect", to: homeForRole(s.role) };
  }
  return { kind: "allow" };
}
