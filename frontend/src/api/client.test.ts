import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, clearToken, setToken, setUnauthorizedHandler } from "./client";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  clearToken();
  setUnauthorizedHandler(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("client API typé", () => {
  it("appelle une URL relative /api/v1 (même origine, pas de CORS)", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { status: "ok" }));
    await api.get("/health");
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/health",
      expect.objectContaining({ method: "GET" })
    );
  });

  it("ajoute Authorization: Bearer quand un jeton est stocké", async () => {
    setToken("jeton-test");
    fetchMock.mockResolvedValue(jsonResponse(200, { status: "ok" }));
    await api.get("/requests");
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer jeton-test");
  });

  it("n'ajoute pas d'en-tête Authorization sans jeton", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { status: "ok" }));
    await api.get("/health");
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it("substitue les paramètres de chemin et encode les valeurs", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: true }));
    await api.get("/missions/{id}", { params: { id: "a b/1" } });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/missions/a%20b%2F1",
      expect.anything()
    );
  });

  it("envoie le corps JSON avec Content-Type application/json", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { otp_sent: true }));
    await api.post("/auth/login", { body: { email: "a@b.c", password: "x" } });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/auth/login");
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify({ email: "a@b.c", password: "x" }));
    expect((init.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
  });

  it("lit les warnings exposés par l'API sur une réponse 2xx", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, { data: [], warnings: ["profil_incomplet", 42, "ok"] })
    );
    const res = await api.get("/requests");
    expect(res.warnings).toEqual(["profil_incomplet", "ok"]);
  });

  it("propage le statut 401, purge le jeton et appelle le handler", async () => {
    setToken("jeton-test");
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    fetchMock.mockResolvedValue(jsonResponse(401, { message: "Non authentifié" }));

    await expect(api.get("/requests")).rejects.toMatchObject({
      name: "ApiError",
      status: 401,
      message: "Non authentifié",
    });
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it("expose les erreurs par champ d'un 422", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(422, {
        message: "Données invalides",
        errors: { email: ["format invalide"], password: ["trop court"] },
      })
    );
    const err = await api
      .post("/auth/register", {
        body: {
          pseudo: "test",
          email: "x",
          phone: "90000000",
          password: "court",
          role: "client",
          consent: true,
        },
      })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(422);
    expect((err as ApiError).errors).toEqual({
      email: ["format invalide"],
      password: ["trop court"],
    });
  });

  it("propage un 428 (politique de contact non acceptée)", async () => {
    fetchMock.mockResolvedValue(jsonResponse(428, { message: "Politique à accepter" }));
    await expect(
      api.post("/missions/{id}/messages", {
        params: { id: "m1" },
        body: { body: "Bonjour" },
      })
    ).rejects.toMatchObject({
      status: 428,
      message: "Politique à accepter",
    });
  });

  it("propage un 429 (limitation de débit)", async () => {
    fetchMock.mockResolvedValue(jsonResponse(429, { message: "Trop de requêtes" }));
    await expect(api.post("/auth/login", { body: { email: "a@b.c", password: "x" } })).rejects.toMatchObject({
      status: 429,
    });
  });

  it("convertit une panne réseau en ApiError status 0", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    await expect(api.get("/health")).rejects.toMatchObject({
      status: 0,
      code: "NETWORK_ERROR",
    });
  });
});

describe("connexion en deux temps (contrat réel)", () => {
  it("étape 1 sans OTP → otp_sent ; étape 2 avec OTP → token + user", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { otp_sent: true, expires_in: 600 }))
      .mockResolvedValueOnce(
        jsonResponse(200, {
          token: "jeton-abc",
          user: { id: "u1", pseudo: "test", role: "client" },
        })
      );

    const step1 = await api.post("/auth/login", {
      body: { email: "client@demo.relais", password: "RelaisDemo!2026" },
    });
    expect("otp_sent" in step1.data && step1.data.otp_sent).toBe(true);

    const step2 = await api.post("/auth/login", {
      body: {
        email: "client@demo.relais",
        password: "RelaisDemo!2026",
        otp: "123456",
      },
    });
    expect(step2.data).toMatchObject({
      token: "jeton-abc",
      user: { pseudo: "test", role: "client" },
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
