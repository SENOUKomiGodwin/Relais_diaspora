import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Prépare les jetons de session pour les tests E2E et les écrit dans
 * `e2e/.auth/tokens.json` (ignoré par git).
 *
 * - Comptes de démonstration (client, livreur, responsable) : vrai
 *   flux OTP (étape 1 → code lu dans les logs `api` → étape 2).
 * - Comptes E2E jetables `e2e+<stamp>@demo.relais` : inscription
 *   réelle à chaque run, connexion OTP, et validation back-office du
 *   provider via le jeton responsable — ainsi les détections de
 *   contenu (blocage 422 → restriction après 3 hits) ne salissent
 *   jamais les comptes de démonstration.
 *
 * Prérequis : `docker compose up -d` avec APP_ENV=local.
 */

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..");
const outDir = join(here, ".auth");
const outFile = join(outDir, "tokens.json");
const API = process.env.E2E_API_URL ?? "http://localhost:8080/api/v1";
const PASSWORD = process.env.E2E_DEMO_PASSWORD ?? "RelaisDemo!2026";

const DEMO = ["client", "livreur", "responsable"] as const;

function lastOtp(): string {
  const logs = execSync("docker compose logs api --since 10m", {
    cwd: repoRoot,
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  const matches = [...logs.matchAll(/OTP de connexion[^:]*: ([0-9]+)/g)];
  const code = matches.at(-1)?.[1];
  if (!code) throw new Error("Aucun OTP récent dans les logs de l'API.");
  return code;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function post(path: string, body: unknown, token?: string): Promise<Response> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return fetch(`${API}${path}`, { method: "POST", headers, body: JSON.stringify(body) });
}

async function login(email: string): Promise<string> {
  const step1 = await post("/auth/login", { email, password: PASSWORD });
  if (!step1.ok) throw new Error(`Login étape 1 refusée pour ${email} (${step1.status})`);

  // Laisser le worker de log écrire le code.
  await sleep(1000);
  const otp = lastOtp();

  const step2 = await post("/auth/login", { email, password: PASSWORD, otp });
  if (!step2.ok) throw new Error(`Login étape 2 refusée pour ${email} (${step2.status})`);
  const body = (await step2.json()) as { token?: string };
  if (!body.token) throw new Error(`Pas de jeton pour ${email}`);
  return body.token;
}

async function registerAndLogin(input: {
  pseudo: string;
  email: string;
  phone: string;
  role: "client" | "intervenant";
  kind?: "livreur";
}): Promise<string> {
  const res = await post("/auth/register", {
    pseudo: input.pseudo,
    email: input.email,
    phone: input.phone,
    password: PASSWORD,
    role: input.role,
    ...(input.kind ? { kind: input.kind } : {}),
    consent: true,
  });
  if (!res.ok && res.status !== 422) {
    throw new Error(`Inscription refusée pour ${input.email} (${res.status})`);
  }
  // 422 = compte déjà existant (run précédent) : on se connecte quand même.
  return login(input.email);
}

async function meId(token: string): Promise<string> {
  const res = await fetch(`${API}/me`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  });
  const body = (await res.json()) as { data?: { id?: string } };
  if (!body.data?.id) throw new Error("GET /me sans id");
  return body.data.id;
}

export default async function globalSetup() {
  const tokens: Record<string, string> = {};
  for (const account of DEMO) {
    tokens[account] = await login(`${account}@demo.relais`);
  }

  // Comptes jetables propres à ce run.
  const stamp = Date.now().toString(36);
  const phoneBase = `+22879${String(Date.now()).slice(-6)}`;
  tokens.e2e_client = await registerAndLogin({
    pseudo: `E2EClient${stamp}`,
    email: `e2e-client-${stamp}@demo.relais`,
    phone: phoneBase,
    role: "client",
  });
  tokens.e2e_livreur = await registerAndLogin({
    pseudo: `E2EProvider${stamp}`,
    email: `e2e-livreur-${stamp}@demo.relais`,
    phone: `${phoneBase}1`,
    role: "intervenant",
    kind: "livreur",
  });

  // L'intervenant E2E doit être validé par le back-office pour déposer
  // des offres (RequireRole intervenant + providerStatus « valide »).
  const providerId = await meId(tokens.e2e_livreur);
  const validation = await post(
    `/backoffice/providers/${providerId}/validate`,
    { approved: true },
    tokens.responsable,
  );
  if (!validation.ok) {
    throw new Error(`Validation back-office du provider E2E refusée (${validation.status})`);
  }

  mkdirSync(outDir, { recursive: true });
  writeFileSync(outFile, JSON.stringify(tokens));
}
