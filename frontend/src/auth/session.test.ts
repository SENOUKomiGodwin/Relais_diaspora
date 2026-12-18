import { beforeEach, describe, expect, it } from "vitest";
import type { Me, Session } from "./session";
import {
  clearSession,
  getSession,
  homeForRole,
  isRestricted,
  providerStatusOf,
  redirectIfAuthedDecision,
  requireAuthDecision,
  requireRoleDecision,
  requireSessionDecision,
  roleOf,
  setSession,
} from "./session";

function session(): Session {
  return { token: "t" };
}

function me(fields: Partial<Me> = {}): Me {
  return { id: "u1", pseudo: "test", role: "client", status: "actif", ...fields };
}

beforeEach(() => {
  clearSession();
});

describe("session", () => {
  it("persiste et relit la session (jeton seul)", () => {
    const s = session();
    setSession(s);
    expect(getSession()).toEqual(s);
    clearSession();
    expect(getSession()).toBeNull();
  });

  it("roleOf lit le rôle du profil GET /me", () => {
    expect(roleOf(me({ role: "client" }))).toBe("client");
    expect(roleOf(me({ role: "intervenant" }))).toBe("intervenant");
    expect(roleOf(me({ role: "responsable" }))).toBe("responsable");
    expect(roleOf(me({ role: "admin" }))).toBe("admin");
    expect(roleOf(null)).toBeNull();
    expect(roleOf(undefined)).toBeNull();
    expect(roleOf(me({ role: undefined }))).toBeNull();
  });

  it("providerStatusOf mappe validation_status (intervenant seul)", () => {
    expect(providerStatusOf(me({ role: "intervenant", validation_status: "valide" }))).toBe("valide");
    expect(providerStatusOf(me({ role: "intervenant", validation_status: "en_attente" }))).toBe("en_attente");
    expect(providerStatusOf(me({ role: "intervenant", validation_status: "refuse" }))).toBe("refuse");
    expect(providerStatusOf(me({ role: "intervenant", validation_status: null }))).toBe("en_attente");
    expect(providerStatusOf(me({ role: "client" }))).toBeUndefined();
    expect(providerStatusOf(null)).toBeUndefined();
  });

  it("isRestricted vrai seulement si restricted_until est dans le futur", () => {
    const now = new Date("2027-01-01T00:00:00Z");
    expect(isRestricted(me({ restricted_until: "2027-06-01T00:00:00Z" }), now)).toBe(true);
    expect(isRestricted(me({ restricted_until: "2026-01-01T00:00:00Z" }), now)).toBe(false);
    expect(isRestricted(me({ restricted_until: null }), now)).toBe(false);
    expect(isRestricted(null, now)).toBe(false);
  });

  it("homeForRole envoie le back-office vers /responsable", () => {
    expect(homeForRole("client")).toBe("/accueil");
    expect(homeForRole("intervenant")).toBe("/accueil");
    expect(homeForRole("responsable")).toBe("/responsable");
    expect(homeForRole("admin")).toBe("/responsable");
    expect(homeForRole(null)).toBe("/accueil");
  });
});

describe("gardes de routes", () => {
  const s = session();

  it("RequireAuth : session inconnue → chargement, absente → /connexion", () => {
    expect(requireAuthDecision({ session: undefined, role: null })).toEqual({ kind: "loading" });
    expect(requireAuthDecision({ session: null, role: null })).toEqual({
      kind: "redirect",
      to: "/connexion",
    });
    expect(requireAuthDecision({ session: s, role: "client" })).toEqual({ kind: "allow" });
  });

  it("attend GET /me avant de décider (mePending → chargement)", () => {
    expect(
      requireAuthDecision({ session: s, role: null, mePending: true }),
    ).toEqual({ kind: "loading" });
    expect(
      requireRoleDecision({ session: s, role: "client", mePending: true }, ["client"]),
    ).toEqual({ kind: "loading" });
  });

  it("RequireAuth : intervenant non validé → /compte-en-attente", () => {
    for (const providerStatus of ["en_attente", "refuse"] as const) {
      expect(
        requireAuthDecision({ session: s, role: "intervenant", providerStatus }),
      ).toEqual({ kind: "redirect", to: "/compte-en-attente" });
    }
    expect(
      requireAuthDecision({ session: s, role: "intervenant", providerStatus: "valide" }),
    ).toEqual({ kind: "allow" });
  });

  it("RequireRole : mauvais rôle → /403, bon rôle → allow", () => {
    const client = { session: s, role: "client" as const };
    expect(requireRoleDecision(client, ["responsable", "admin"])).toEqual({
      kind: "redirect",
      to: "/403",
    });
    expect(requireRoleDecision(client)).toEqual({ kind: "allow" });

    const admin = { session: s, role: "admin" as const };
    expect(requireRoleDecision(admin, ["responsable", "admin"])).toEqual({ kind: "allow" });
  });

  it("RedirectIfAuthed : anonyme → allow, connecté → accueil du rôle", () => {
    expect(redirectIfAuthedDecision({ session: null, role: null })).toEqual({ kind: "allow" });
    expect(redirectIfAuthedDecision({ session: undefined, role: null })).toEqual({
      kind: "loading",
    });
    expect(
      redirectIfAuthedDecision({ session: s, role: "client" }),
    ).toEqual({ kind: "redirect", to: "/accueil" });
    expect(
      redirectIfAuthedDecision({ session: s, role: "admin" }),
    ).toEqual({ kind: "redirect", to: "/responsable" });
  });

  it("RequireSession : session requise mais JAMAIS de redirection « en attente »", () => {
    expect(requireSessionDecision({ session: undefined, role: null })).toEqual({ kind: "loading" });
    expect(requireSessionDecision({ session: null, role: null })).toEqual({
      kind: "redirect",
      to: "/connexion",
    });
    expect(requireSessionDecision({ session: s, role: null, mePending: true })).toEqual({
      kind: "loading",
    });
    // Intervenant en attente ou refusé : allow (sinon boucle sur /compte-en-attente).
    for (const providerStatus of ["en_attente", "refuse", "valide"] as const) {
      expect(
        requireSessionDecision({ session: s, role: "intervenant", providerStatus }),
      ).toEqual({ kind: "allow" });
    }
    expect(requireSessionDecision({ session: s, role: "client" })).toEqual({ kind: "allow" });
  });

  it("RedirectIfAuthed : intervenant non validé → écran dédié", () => {
    expect(
      redirectIfAuthedDecision({
        session: s,
        role: "intervenant",
        providerStatus: "en_attente",
      }),
    ).toEqual({ kind: "redirect", to: "/compte-en-attente" });
  });
});
