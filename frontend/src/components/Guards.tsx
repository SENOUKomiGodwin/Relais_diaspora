import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import type { Role } from "../auth/session";
import {
  redirectIfAuthedDecision,
  requireAuthDecision,
  requireRoleDecision,
  requireSessionDecision,
} from "../auth/session";

type GuardProps = {
  children: ReactNode;
  /** Rôles autorisés ; `undefined` = tout utilisateur connecté. */
  roles?: Role[];
};

function Loading() {
  return <main className="flex min-h-dvh items-center justify-center text-sm text-[#64748B]">Chargement…</main>;
}

/** Exige une session : sinon retour à /connexion ; un intervenant non validé
 *  est renvoyé vers l'écran « compte en attente ». */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { session, me, role, providerStatus } = useAuth();
  const location = useLocation();
  const decision = requireAuthDecision({
    session,
    role,
    providerStatus,
    mePending: session != null && me === undefined,
  });

  if (decision.kind === "loading") return <Loading />;
  if (decision.kind === "redirect") {
    const state = decision.to === "/connexion" ? { from: location.pathname } : undefined;
    return <Navigate to={decision.to} replace state={state} />;
  }
  return <>{children}</>;
}

/** Exige une session sans rediriger l'intervenant non validé — pour
 *  l'écran /compte-en-attente (sinon boucle de redirection). */
export function RequireSession({ children }: { children: ReactNode }) {
  const { session, me } = useAuth();
  const location = useLocation();
  const decision = requireSessionDecision({
    session,
    role: null,
    mePending: session != null && me === undefined,
  });

  if (decision.kind === "loading") return <Loading />;
  if (decision.kind === "redirect") {
    const state = decision.to === "/connexion" ? { from: location.pathname } : undefined;
    return <Navigate to={decision.to} replace state={state} />;
  }
  return <>{children}</>;
}

/** Exige un rôle (et pour l'intervenant, un profil validé → sinon écran dédié). */
export function RequireRole({ children, roles }: GuardProps) {
  const { session, me, role, providerStatus } = useAuth();
  const decision = requireRoleDecision(
    { session, role, providerStatus, mePending: session != null && me === undefined },
    roles,
  );

  if (decision.kind === "loading") return <Loading />;
  if (decision.kind === "redirect") return <Navigate to={decision.to} replace />;
  return <>{children}</>;
}

/** Redirige un utilisateur déjà connecté loin des pages publiques d'auth. */
export function RedirectIfAuthed({ children }: { children: ReactNode }) {
  const { session, me, role, providerStatus } = useAuth();
  const decision = redirectIfAuthedDecision({
    session,
    role,
    providerStatus,
    mePending: session != null && me === undefined,
  });

  if (decision.kind === "loading") return <Loading />;
  if (decision.kind === "redirect") return <Navigate to={decision.to} replace />;
  return <>{children}</>;
}
