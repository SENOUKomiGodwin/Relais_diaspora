import { expect, test } from "@playwright/test";
import { TINY_PNG, apiCall, lastPaymentOtp, newAuthedPage, tokenFor, waitForApi } from "./helpers";

/**
 * Parcours E2E « course complète » (F4) — le parcours le plus long de
 * l'application, 100 % par l'interface :
 *
 *   client publie une demande de course → intervenant dépose une offre
 *   → client accepte → mission « attribuée » → intervenant déclare
 *   « en cours », « preuve déposée » (vraie image), « en route »
 *   → client génère le code de remise → intervenant le saisit → « livrée »
 *   → client lance le paiement → webhook PSP séquestre les fonds
 *   → client confirme par OTP → intervenant confirme par OTP → clôturé
 *   → le reçu s'affiche.
 *
 * Les OTP de paiement sont lus dans les logs de l'API (APP_ENV=local),
 * comme le font les scripts smoke. Prérequis : pile Docker démarrée.
 */

const API_MISSION = (token: string, missionId: string) =>
  apiCall<{ data?: { payment?: { status?: string } | null } }>(
    token,
    "GET",
    `/missions/${missionId}`,
  );

async function paymentStatus(token: string, missionId: string) {
  const { json } = await API_MISSION(token, missionId);
  return json.data?.payment?.status ?? null;
}

/** Saisit un code à 6 cases (OTP paiement ou code de remise). */
async function fillCode(page: import("@playwright/test").Page, code: string) {
  for (let i = 0; i < code.length; i++) {
    await page.getByLabel(`Chiffre ${i + 1}`).fill(code[i]);
  }
}

test("parcours complet : demande → offre → mission → livraison → paiement → reçu", async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const stamp = Date.now().toString(36);
  const title = `Course complète E2E ${stamp}`;

  const client = await newAuthedPage(browser, "e2e_client");
  const provider = await newAuthedPage(browser, "e2e_livreur");
  client.page.on("dialog", (d) => void d.accept());
  provider.page.on("dialog", (d) => void d.accept());

  try {
    // — 1. Le client publie une demande de course —
    await client.page.goto("/nouvelle-mission");
    await client.page.getByLabel("Titre de la demande").fill(title);
    await client.page.getByLabel("Description").fill("Course complète E2E, à ignorer.");
    await client.page.getByLabel(/Lieu public/).fill("Lomé, E2E");
    await client.page.getByLabel(/Budget maximum/).fill("20000");
    await client.page.getByLabel("Lieu de ramassage").fill("Marché test");
    await client.page.getByLabel("Lieu de livraison").fill("Domicile test");
    await client.page.getByLabel("Article 1").fill("Riz 25kg");
    await client.page.getByRole("button", { name: "Publier la demande" }).click();

    await expect(client.page).toHaveURL(/\/mes-demandes/);
    const requestLink = client.page.locator(`a[href^="/demande/"]`, { hasText: title }).first();
    await expect(requestLink).toBeVisible();
    const requestUrl = await requestLink.getAttribute("href");
    expect(requestUrl).toBeTruthy();

    // — 2. L'intervenant voit la demande et dépose une offre —
    await provider.page.goto(requestUrl!);
    await provider.page.getByRole("link", { name: "Faire une offre" }).click();
    await provider.page.getByLabel(/tarif proposé/).fill("15000");
    await provider.page.getByLabel(/Délai de réalisation/).fill("24");
    await provider.page.getByRole("button", { name: "Envoyer mon offre" }).click();
    await expect(provider.page).toHaveURL(new RegExp(requestUrl!.replace("?", "\\?")));

    // — 3. Le client accepte l'offre → mission créée —
    await client.page.goto(requestUrl!);
    await client.page.getByRole("button", { name: "Choisir cette offre" }).click();
    await expect(client.page).toHaveURL(/\/missions\/[0-9a-f-]+/);
    await expect(client.page.getByText("Attribuée", { exact: true })).toBeVisible();
    const missionUrl = client.page.url();
    const missionId = missionUrl.split("/missions/")[1];

    // — 4. L'intervenant déclare les étapes : en cours → preuve → en route —
    await provider.page.goto(missionUrl);
    const stepSelect = provider.page.getByLabel("Étape visée");
    const stepForm = provider.page.getByRole("button", { name: "Envoyer l'étape" });

    await stepSelect.selectOption("en_cours");
    await stepForm.click();
    await expect(provider.page.getByText(/Statut : En cours/)).toBeVisible();

    await stepSelect.selectOption("preuve_deposee");
    await provider.page.locator('input[type="file"]').setInputFiles(TINY_PNG);
    await stepForm.click();
    await expect(provider.page.getByText(/Statut : Preuve déposée/)).toBeVisible();
    await expect(provider.page.getByText("Preuves déposées")).toBeVisible();

    await stepSelect.selectOption("en_route");
    await stepForm.click();
    await expect(provider.page.getByText(/Statut : En route/)).toBeVisible();

    // — 5. Le client génère le code de remise (affichage unique) —
    await client.page.goto(missionUrl);
    await client.page.getByRole("button", { name: "Générer le code de remise" }).click();
    const codeEl = client.page.locator("p.font-mono").filter({ hasText: /^\d{6}$/ });
    await expect(codeEl).toBeVisible();
    const deliveryCode = (await codeEl.textContent())!.trim();
    expect(deliveryCode).toMatch(/^\d{6}$/);

    // — 6. L'intervenant saisit le code → mission « livrée » —
    await provider.page.goto(`${missionUrl}/validation-livraison`);
    await fillCode(provider.page, deliveryCode);
    await provider.page.getByRole("button", { name: "Confirmer la remise" }).click();
    await expect(provider.page.getByText("Remise validée")).toBeVisible();
    await expect(provider.page.getByText(/Livrée/).first()).toBeVisible();

    // — 7. Le client lance le paiement → le webhook PSP séquestre les fonds —
    const clientToken = tokenFor("e2e_client");
    await client.page.goto(`${missionUrl}/paiement`);
    await client.page.getByRole("button", { name: /^Payer/ }).click();
    await waitForApi(
      () => paymentStatus(clientToken, missionId),
      (s) => s === "sequestre",
      45_000,
    );
    await expect(client.page.getByText("Statut du paiement")).toBeVisible();

    // — 8. Le client confirme la remise par OTP → versement envoyé —
    await client.page.getByRole("button", { name: /Valider la remise \(code OTP\)/ }).click();
    await expect(client.page.getByText("Code de confirmation envoyé")).toBeVisible();
    await client.page.waitForTimeout(1200); // laisser l'OTP se journaliser
    await fillCode(client.page, lastPaymentOtp());
    await client.page.getByRole("button", { name: "Confirmer avec le code" }).click();
    await waitForApi(
      () => paymentStatus(clientToken, missionId),
      (s) => s === "attente_confirmation" || s === "versement_envoye",
      30_000,
    );

    // — 9. L'intervenant confirme la réception par OTP → clôturé —
    const providerToken = tokenFor("e2e_livreur");
    await waitForApi(
      () => paymentStatus(providerToken, missionId),
      (s) => s === "attente_confirmation",
      30_000,
    );
    await provider.page.goto(`${missionUrl}/paiement`);
    await provider.page.getByRole("button", { name: "Confirmer la réception", exact: true }).click();
    await expect(provider.page.getByText("Code de confirmation envoyé")).toBeVisible();
    await provider.page.waitForTimeout(1200);
    await fillCode(provider.page, lastPaymentOtp());
    await provider.page.getByRole("button", { name: "Confirmer avec le code" }).click();
    await waitForApi(
      () => paymentStatus(providerToken, missionId),
      (s) => s === "cloture",
      30_000,
    );

    // — 10. Le reçu s'affiche côté client —
    await client.page.goto(`${missionUrl}/recu`);
    await expect(
      client.page.getByRole("heading", { name: "Paiement clôturé" }),
    ).toBeVisible();
    await expect(client.page.getByText(/Réf\./)).toBeVisible();
    await expect(client.page.getByText("Payeur")).toBeVisible();
  } finally {
    await client.context.close();
    await provider.context.close();
  }
});
