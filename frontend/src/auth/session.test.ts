import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "./session";
import {
  clearSession,
  getSession,
  homeForRole,
  redirectIfAuthedDecision,
  requireAuthDecision,
  requireRoleDecision,
  resolveProviderStatus,
  roleOf,
  setSession,
} from "./session";
import { api, ApiError } from "../api/client";

vi.mock("../api/client", async (importOriginal) => {
  const mod = await importOriginal<typeof import("../api/client")>();
  return { ...mod, api: { ...mod.api, get: vi.fn() } };
});

const apiGet = vi.mocked(api.get);

function session(role: string, extra: Partial<Session> = {}): Session {
  return {
    token: "t",
    user: { id: "u1", pseudo: "test", role: role as Session["user"]["role"] },
    ...extra,
  };
}

beforeEach(() => {
  clearSession();
  apiGet.mockReset();
});

describe("session", () => {
  it("persiste et relit la session", () => {
    const s = session("client");
    setSession(s);
    expect(getSession()).toEqual(s);
    clearSession();
    expect(getSession()).toBeNull();
  });

  it("roleOf ne reconnaît que les rôles du contrat", () => {
    expect(roleOf(session("client"))).toBe("client");
    expect(roleOf(session("intervenant"))).toBe("intervenant");
    expect(roleOf(session("responsable"))).toBe("responsable");
    expect(roleOf(session("admin"))).toBe("admin");
    expect(roleOf(null)).toBeNull();
  });

  it("homeForRole envoie le back-office vers /responsable", () => {
    expect(homeForRole("client")).toBe("/accueil");
    expect(homeForRole("intervenant")).toBe("/accueil");
    expect(homeForRole("responsable")).toBe("/responsable");
    expect(homeForRole("admin")).toBe("/responsable");
    expect(homeForRole(null)).toBe("/accueil");
  });
});

describe("resolveProviderStatus (sonde GET /requests)", () => {
  it("intervenant validé quand GET /requests répond", async () => {
    apiGet.mockResolvedValue({ data: [], warnings: [] } as never);
    const status = await resolveProviderStatus(session("intervenant"));
    expect(status).toBe("valide");
    expect(apiGet).toHaveBeenCalledWith("/requests");
  });

  it("intervenant en attente quand GET /requests répond 403", async () => {
    apiGet.mockRejectedValue(new ApiError(403, "Intervenant non validé"));
    expect(await resolveProviderStatus(session("intervenant"))).toBe("en_attente");
  });

  it("statut inconnu sur erreur réseau, sans bloquer", async () => {
    apiGet.mockRejectedValue(new ApiError(0, "Injoignable"));
    expect(await resolveProviderStatus(session("intervenant"))).toBe("inconnu");
  });

  it("ne sonde pas un statut déjà connu", async () => {
    const s = session("intervenant", { providerStatus: "valide" });
    expect(await resolveProviderStatus(s)).toBe("valide");
    expect(apiGet).not.toHaveBeenCalled();
  });
});

describe("gardes de routes", () => {
  it("RequireAuth : session inconnue → chargement, absente → /connexion", () => {
    expect(requireAuthDecision({ session: undefined, role: null })).toEqual({ kind: "loading" });
    expect(requireAuthDecision({ session: null, role: null })).toEqual({
      kind: "redirect",
      to: "/connexion",
    });
    expect(requireAuthDecision({ session: session("client"), role: "client" })).toEqual({
      kind: "allow",
    });
  });

  it("RequireAuth : intervenant en attente → /compte-en-attente", () => {
    const s = session("intervenant");
    expect(
      requireAuthDecision({ session: s, role: "intervenant", providerStatus: "en_attente" })
    ).toEqual({ kind: "redirect", to: "/compte-en-attente" });
    expect(
      requireAuthDecision({ session: s, role: "intervenant", providerStatus: "valide" })
    ).toEqual({ kind: "allow" });
  });

  it("RequireRole : mauvais rôle → /403, bon rôle → allow", () => {
    const client = { session: session("client"), role: "client" as const };
    expect(requireRoleDecision(client, ["responsable", "admin"])).toEqual({
      kind: "redirect",
      to: "/403",
    });
    expect(requireRoleDecision(client)).toEqual({ kind: "allow" });

    const admin = { session: session("admin"), role: "admin" as const };
    expect(requireRoleDecision(admin, ["responsable", "admin"])).toEqual({ kind: "allow" });
  });

  it("RedirectIfAuthed : anonyme → allow, connecté → accueil du rôle", () => {
    expect(redirectIfAuthedDecision({ session: null, role: null })).toEqual({ kind: "allow" });
    expect(redirectIfAuthedDecision({ session: undefined, role: null })).toEqual({
      kind: "loading",
    });
    expect(
      redirectIfAuthedDecision({ session: session("client"), role: "client" })
    ).toEqual({ kind: "redirect", to: "/accueil" });
    expect(
      redirectIfAuthedDecision({ session: session("admin"), role: "admin" })
    ).toEqual({ kind: "redirect", to: "/responsable" });
  });

  it("RedirectIfAuthed : intervenant en attente → écran dédié", () => {
    const s = session("intervenant");
    expect(
      redirectIfAuthedDecision({ session: s, role: "intervenant", providerStatus: "en_attente" })
    ).toEqual({ kind: "redirect", to: "/compte-en-attente" });
  });
});
