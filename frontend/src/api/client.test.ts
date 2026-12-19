import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, api } from "./client";

/**
 * Le WAF (nginx/ModSecurity) répond 400/403 avec une page HTML avant
 * l'API. Le client doit transformer ça en ApiError lisible en français
 * au lieu de planter sur une SyntaxError — et ne jamais casser
 * l'interface sur une réponse 2xx non JSON.
 */

function htmlResponse(status: number): Response {
  return new Response("<html><body>ModSecurity: Access denied</body></html>", {
    status,
    headers: { "content-type": "text/html; charset=UTF-8" },
  });
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function mockFetch(response: Response | (() => Response)) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => (typeof response === "function" ? response() : response)),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("client API — réponses hors JSON (WAF)", () => {
  it("400 HTML → ApiError 400 NON_JSON avec message français", async () => {
    mockFetch(htmlResponse(400));
    const err = await api.post("/missions/{id}/messages", {
      params: { id: "m1" },
      body: { body: "test" },
    }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(400);
    expect((err as ApiError).code).toBe("NON_JSON");
    expect((err as ApiError).message).toMatch(/protection du site/i);
  });

  it("403 HTML → ApiError 403 NON_JSON", async () => {
    mockFetch(htmlResponse(403));
    const err = await api.get("/missions/{id}", { params: { id: "m1" } }).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(403);
    expect((err as ApiError).code).toBe("NON_JSON");
  });

  it("200 HTML (captive portal) → ApiError NON_JSON au lieu d'une SyntaxError", async () => {
    mockFetch(htmlResponse(200));
    const err = await api.get("/missions/{id}", { params: { id: "m1" } }).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe("NON_JSON");
    expect((err as ApiError).message).toMatch(/réponse inattendue/i);
  });

  it("JSON malformé sur une erreur → message générique, pas de crash", async () => {
    mockFetch(
      new Response("{pas du json", {
        status: 500,
        headers: { "content-type": "application/json" },
      }),
    );
    const err = await api.get("/missions/{id}", { params: { id: "m1" } }).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(500);
    expect((err as ApiError).message).toBe("Erreur 500");
  });

  it("422 JSON → comportement inchangé (message + errors par champ)", async () => {
    mockFetch(
      jsonResponse(422, {
        message: "Les données sont invalides.",
        errors: { body: ["Ce message contient des coordonnées interdites."] },
      }),
    );
    const err = (await api
      .post("/missions/{id}/messages", {
        params: { id: "m1" },
        body: { body: "x" },
      })
      .catch((e: unknown) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(422);
    expect(err.message).toBe("Les données sont invalides.");
    expect(err.errors?.body?.[0]).toMatch(/coordonnées interdites/);
  });

  it("200 JSON → data + warnings lus normalement", async () => {
    mockFetch(
      jsonResponse(200, {
        data: { id: "m1" },
        warnings: ["body : numéro masqué"],
      }),
    );
    const res = await api.get("/missions/{id}", { params: { id: "m1" } });
    expect(res.warnings).toEqual(["body : numéro masqué"]);
    expect(res.data).toMatchObject({ data: { id: "m1" } });
  });
});
