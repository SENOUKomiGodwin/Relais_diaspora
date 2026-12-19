// Vérif débordement horizontal — écrans principaux à 360/390/768/1280 px.
// Usage : node scripts/check-responsive.mjs  (pile Docker requise)
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), ".."); // frontend/
const BASE = process.env.BASE ?? "http://localhost:8080";
const tokens = JSON.parse(
  readFileSync(resolve(ROOT, "e2e/.auth/tokens.json"), "utf8"),
);

const missionId = await (await fetch(`${BASE}/api/v1/missions`, {
  headers: { Authorization: `Bearer ${tokens.e2e_client}`, Accept: "application/json" },
})).json().then((b) => (b?.data ?? b)?.[0]?.id ?? null);

const PAGES = [
  ["accueil", "/accueil", "e2e_client"],
  ["connexion", "/connexion", ""],
  ["nouvelle-mission", "/nouvelle-mission", "e2e_client"],
  ["detail-mission", `/missions/${missionId}`, "e2e_client"],
  ["chat", `/missions/${missionId}/chat`, "e2e_client"],
  ["backoffice", "/responsable", "responsable"],
];
const WIDTHS = [360, 390, 768, 1280];

const browser = await chromium.launch();
let failures = 0;
for (const width of WIDTHS) {
  for (const [name, path, tk] of PAGES) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 } });
    const page = await ctx.newPage();
    if (tk) {
      const token = tokens[tk];
      await page.addInitScript(([t]) => {
        sessionStorage.setItem("rd_session", JSON.stringify({ token: t }));
        sessionStorage.setItem("rd_token", t);
      }, [token]);
    }
    await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    const res = await page.evaluate(() => {
      const de = document.documentElement;
      const overflow = de.scrollWidth - de.clientWidth;
      const culprits = [];
      if (overflow > 1) {
        for (const el of document.querySelectorAll("*")) {
          const r = el.getBoundingClientRect();
          if (r.right > de.clientWidth + 1 && r.width > 20) {
            culprits.push(
              `${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? "." + el.className.split(" ").slice(0, 2).join(".") : ""} right=${Math.round(r.right)}`,
            );
            if (culprits.length >= 5) break;
          }
        }
      }
      return { overflow, culprits };
    });
    const ok = res.overflow <= 1;
    if (!ok) failures++;
    console.log(
      `${ok ? "OK " : "KO "} ${width}px ${name}: débordement=${res.overflow}px${res.culprits.length ? " → " + res.culprits.join(" | ") : ""}`,
    );
    await ctx.close();
  }
}
await browser.close();
console.log(failures ? `\n${failures} débordement(s)` : "\nAucun débordement horizontal.");
process.exit(failures ? 1 : 0);
