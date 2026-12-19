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
