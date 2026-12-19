#!/usr/bin/env node
// Audit Lighthouse (profil mobile) sur la pile Docker http://localhost:8080.
//
// sessionStorage étant propre à chaque onglet, on ne peut pas injecter la
// session via --extra-headers. Ce script lance Chrome avec le débogage distant,
// active Target.setAutoAttach et enregistre Page.addScriptToEvaluateOnNewDocument
// sur chaque nouvel onglet : le script pose rd_session/rd_token AVANT que le
// code de l'app ne s'exécute. Lighthouse --port se connecte à cette instance.
//
// Usage : node scripts/lighthouse-audit.mjs [--only nom1,nom2]
// Prérequis : docker compose up -d (nginx sur :8080) et e2e/.auth/tokens.json
// (généré par `npm run test:e2e` — global-setup).
// Sortie : docs/qualite/lighthouse/<nom>.json + scores affichés.

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FRONT = resolve(ROOT, "frontend");
const OUT_DIR = resolve(ROOT, process.env.LIGHTHOUSE_OUT ?? "docs/qualite/lighthouse");
const BASE = process.env.LIGHTHOUSE_BASE ?? "http://localhost:8080";
const TOKENS_PATH = resolve(FRONT, "e2e/.auth/tokens.json");
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "C:/Users/ADN/AppData/Local/ms-playwright/chromium-1260/chrome-win64/chrome.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
].filter(Boolean);
const CHROME = CHROME_CANDIDATES.find((p) => existsSync(p));

if (!CHROME) {
  console.error("Chrome introuvable — définir CHROME_PATH.");
  process.exit(1);
}
if (!existsSync(TOKENS_PATH)) {
  console.error("e2e/.auth/tokens.json absent — lancer `npm run test:e2e` d'abord.");
  process.exit(1);
}
const tokens = JSON.parse(readFileSync(TOKENS_PATH, "utf8"));

// --- Liste des écrans à auditer -------------------------------------------
// token : clé dans tokens.json ("" = page publique).
// path  : chemin SPA. mission/chat sont résolus via l'API avec le jeton client.
async function firstMissionId(token) {
  const res = await fetch(`${BASE}/api/v1/missions`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  });
  if (!res.ok) return null;
  const body = await res.json();
  const list = body?.data ?? body;
  return Array.isArray(list) && list.length > 0 ? String(list[0].id) : null;
}

const missionId = await firstMissionId(tokens.e2e_client ?? tokens.client);
const PAGES = [
  { name: "connexion", path: "/connexion", token: "" },
  { name: "accueil", path: "/accueil", token: "e2e_client" },
  { name: "nouvelle-mission", path: "/nouvelle-mission", token: "e2e_client" },
  missionId
    ? { name: "detail-mission", path: `/missions/${missionId}`, token: "e2e_client" }
    : null,
  missionId
    ? { name: "chat", path: `/missions/${missionId}/chat`, token: "e2e_client" }
    : null,
  { name: "backoffice", path: "/responsable", token: "responsable" },
].filter(Boolean);

// --- Chrome headless + CDP -------------------------------------------------
const profile = resolve(FRONT, "node_modules/.cache/lh-profile");
mkdirSync(profile, { recursive: true });
const chrome = spawn(CHROME, [
  "--headless=new",
  "--remote-debugging-port=0",
  `--user-data-dir=${profile}`,
  "--no-first-run",
  "--disable-gpu",
  "about:blank",
]);
let chromeErr = "";
chrome.stderr.on("data", (d) => (chromeErr += d));
chrome.stdout.on("data", (d) => (chromeErr += d));

const wsUrl = await new Promise((ok, ko) => {
  const t = setTimeout(() => ko(new Error("Chrome n'a pas exposé DevTools")), 20000);
  const check = () => {
    const m = chromeErr.match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) {
      clearTimeout(t);
      ok(m[1]);
    } else setTimeout(check, 200);
  };
  check();
});
const port = new URL(wsUrl).port;
console.log(`Chrome CDP : ${wsUrl}`);

// --- Session injectée dans chaque nouvel onglet ----------------------------
let currentToken = "";
const pending = new Map();
let msgId = 0;
const ws = new WebSocket(wsUrl);
await new Promise((ok, ko) => {
  ws.onopen = ok;
  ws.onerror = ko;
});
const sessions = new Map(); // sessionId -> targetInfo

function send(method, params = {}, sessionId) {
  const id = ++msgId;
  ws.send(JSON.stringify({ id, method, params, sessionId }));
  return new Promise((ok) => pending.set(id, ok));
}
ws.onmessage = async (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg.result ?? msg.error);
    pending.delete(msg.id);
    return;
  }
  if (msg.method === "Target.attachedToTarget") {
    const { sessionId, targetInfo } = msg.params;
    sessions.set(sessionId, targetInfo);
    await send("Page.enable", {}, sessionId).catch(() => {});
    if (targetInfo.type === "page") {
      const token = tokens[currentToken] ?? "";
      const src = `try{const t=${JSON.stringify(token)};` +
        `sessionStorage.setItem('rd_session',JSON.stringify({token:t}));` +
        `sessionStorage.setItem('rd_token',t);}catch(e){}`;
      await send("Page.addScriptToEvaluateOnNewDocument", { source: src }, sessionId).catch(() => {});
    }
    await send("Runtime.runIfWaitingForDebugger", {}, sessionId).catch(() => {});
  }
};
await send("Target.setAutoAttach", {
  autoAttach: true,
  waitForDebuggerOnStart: false,
  flatten: true,
});
console.log("Auto-attach CDP actif — session injectée par onglet.");

// --- Audits ----------------------------------------------------------------
mkdirSync(OUT_DIR, { recursive: true });
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "")
  .replace("--only=", "")
  .split(",")
  .filter(Boolean);

const results = [];
for (const page of PAGES) {
  if (only.length && !only.includes(page.name)) continue;
  currentToken = page.token;
  const url = `${BASE}${page.path}`;
  console.log(`\n=== ${page.name} — ${url} ===`);
  const outJson = resolve(OUT_DIR, `${page.name}.json`);
  const run = spawnSync(
    "npx",
    [
      "lighthouse", url,
      "--port", port,
      "--output", "json",
      "--output-path", outJson,
      "--quiet",
      "--chrome-flags=--headless=new",
      "--max-wait-for-load=45000",
    ],
    { cwd: FRONT, encoding: "utf8", timeout: 150000, shell: true },
  );
  if (run.status !== 0) {
    console.error(
      `  échec lighthouse (status=${run.status} signal=${run.signal} error=${run.error?.message ?? "none"}) : ${(run.stderr || run.stdout || "").slice(-600)}`,
    );
    results.push({ name: page.name, error: true });
    continue;
  }
  try {
    const report = JSON.parse(readFileSync(outJson, "utf8"));
    const cats = report.categories ?? {};
    const score = (k) => Math.round((cats[k]?.score ?? 0) * 100);
    const row = {
      name: page.name,
      performance: score("performance"),
      accessibilite: score("accessibility"),
      bonnesPratiques: score("best-practices"),
      pwa: score("pwa"),
      seo: score("seo"),
    };
    results.push(row);
    console.log(
      `  perf=${row.performance} a11y=${row.accessibilite} bp=${row.bonnesPratiques} pwa=${row.pwa} seo=${row.seo}`,
    );
    writeFileSync(resolve(OUT_DIR, `${page.name}.json`), JSON.stringify(report));
  } catch (e) {
    console.error(`  rapport illisible : ${e.message}`);
    results.push({ name: page.name, error: true });
  }
}

console.log("\n=== RÉSUMÉ ===");
for (const r of results) console.log(JSON.stringify(r));

ws.close();
chrome.kill();
process.exit(0);
