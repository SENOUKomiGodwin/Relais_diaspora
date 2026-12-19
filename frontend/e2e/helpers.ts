import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Browser, BrowserContext, Page } from "@playwright/test";

/**
 * Helpers E2E : chaque rôle a son propre contexte navigateur avec le
 * jeton `rd_token` injecté en sessionStorage avant le chargement de
 * l'application (la session = jeton seul, GET /me recharge le profil).
 */

export type DemoAccount = "client" | "livreur" | "responsable" | "e2e_client" | "e2e_livreur";

const here = dirname(fileURLToPath(import.meta.url));
const tokensFile = join(here, ".auth", "tokens.json");

function loadTokens(): Record<DemoAccount, string> {
  return JSON.parse(readFileSync(tokensFile, "utf-8")) as Record<DemoAccount, string>;
}

export function tokenFor(account: DemoAccount): string {
  return loadTokens()[account];
}

const repoRoot = join(here, "..", "..");
const API = process.env.E2E_API_URL ?? "http://localhost:8080/api/v1";

/**
 * Dernier OTP de paiement journalisé par l'API (APP_ENV=local).
 * À appeler APRÈS `POST /payments/{id}/otp` — le code est à usage unique
 * et le plus récent des logs est le bon.
 */
export function lastPaymentOtp(): string {
  const logs = execSync("docker compose logs api --since 10m", {
    cwd: repoRoot,
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  const matches = [...logs.matchAll(/OTP paiement[^:]*: ([0-9]+)/g)];
  const code = matches.at(-1)?.[1];
  if (!code) throw new Error("Aucun OTP paiement récent dans les logs de l'API.");
  return code;
}

/** Petit client fetch authentifié pour préparer/vérifier une mission. */
export async function apiCall<T = unknown>(
  token: string,
  method: "GET" | "POST",
  path: string,
  body?: unknown,
): Promise<{ status: number; json: T }> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const json = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, json };
}

/** Attend qu'un prédicat sur une ressource API soit vrai (sondage 1 s). */
export async function waitForApi<T>(
  fetcher: () => Promise<T>,
  predicate: (value: T) => boolean,
  timeoutMs = 30_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let last: T | undefined;
  while (Date.now() < deadline) {
    last = await fetcher().catch(() => undefined as T);
    if (last !== undefined && predicate(last)) return last;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`waitForApi : condition non remplie après ${timeoutMs} ms`);
}

/** PNG 1×1 valide pour `setInputFiles` (preuve photo E2E). */
export const TINY_PNG = {
  name: "preuve-e2e.png",
  mimeType: "image/png",
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  ),
};

export async function newAuthedPage(
  browser: Browser,
  account: DemoAccount,
): Promise<{ context: BrowserContext; page: Page }> {
  const token = loadTokens()[account];
  const context = await browser.newContext({ locale: "fr-FR" });
  await context.addInitScript((t) => {
    // session.ts lit `rd_session` (JSON) ; client.ts lit `rd_token`.
    window.sessionStorage.setItem("rd_session", JSON.stringify({ token: t }));
    window.sessionStorage.setItem("rd_token", t);
  }, token);
  const page = await context.newPage();
  return { context, page };
}
