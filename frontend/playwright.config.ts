import { defineConfig } from "@playwright/test";

/**
 * Tests E2E des parcours critiques (F3) contre la pile Docker réelle :
 * `docker compose up -d` doit tourner (front sur :8080).
 * Les jetons de session sont créés par `e2e/global-setup.ts` :
 * inscription + vrai flux OTP (code lu dans les logs `api`).
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: "http://localhost:8080",
    locale: "fr-FR",
    trace: "retain-on-failure",
  },
});
