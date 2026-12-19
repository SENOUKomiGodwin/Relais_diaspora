import { expect, test } from "@playwright/test";
import { newAuthedPage } from "./helpers";

/**
 * Parcours E2E « course complète » (F3) :
 * le client publie une demande de course, l'intervenant validé la voit,
 * dépose une offre, le client l'accepte → mission créée, puis le chat
 * bloque un message contenant des coordonnées (détection 422).
 *
 * Prérequis : pile Docker démarrée (`docker compose up -d --build`).
 */

test("parcours complet : demande → offre → acceptation → mission → chat bloqué", async ({
  browser,
}) => {
  const stamp = Date.now().toString(36);
  const title = `Courses E2E ${stamp}`;

  const client = await newAuthedPage(browser, "e2e_client");
  const provider = await newAuthedPage(browser, "e2e_livreur");
  client.page.on("dialog", (d) => void d.accept());
  provider.page.on("dialog", (d) => void d.accept());

  try {
    // 1. Le client publie une demande de course.
    await client.page.goto("/nouvelle-mission");
    await client.page.getByLabel("Titre de la demande").fill(title);
    await client.page.getByLabel("Description").fill("Courses de test E2E, à ignorer.");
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

    // 2. L'intervenant voit la demande et dépose une offre.
    await provider.page.goto(requestUrl!);
    await provider.page.getByRole("link", { name: "Faire une offre" }).click();
    await expect(provider.page).toHaveURL(/\/demande\/.+\/offres/);
    await provider.page.getByLabel(/tarif proposé/).fill("15000");
    await provider.page.getByLabel(/Délai de réalisation/).fill("24");
    await provider.page.getByRole("button", { name: "Envoyer mon offre" }).click();
    await expect(provider.page).toHaveURL(new RegExp(requestUrl!.replace("?", "\\?")));

    // 3. Le client accepte l'offre → mission créée.
    await client.page.goto(requestUrl!);
    await client.page.getByRole("button", { name: "Choisir cette offre" }).click();
    await expect(client.page).toHaveURL(/\/missions\/[0-9a-f-]+/);
    await expect(client.page.getByText("Attribuée", { exact: true })).toBeVisible();
    const missionUrl = client.page.url();

    // 4. Le chat : premier envoi → 428 → encart politique à accepter.
    //    Le brouillon est conservé : on le renvoie après acceptation.
    await client.page.goto(`${missionUrl}/chat`);
    await client.page.getByPlaceholder("Votre message...").fill("Bonjour, premiers échanges.");
    await client.page.getByRole("button", { name: "Envoyer" }).click();
    const acceptPolicy = client.page.getByRole("button", { name: "J'accepte la politique" });
    await expect(acceptPolicy).toBeVisible();
    await acceptPolicy.click();
    await expect(acceptPolicy).toBeHidden();
    await client.page.getByRole("button", { name: "Envoyer" }).click();
    await expect(client.page.getByText("Bonjour, premiers échanges.")).toBeVisible();

    // 5. Message avec coordonnées → 422 détection → « Contact bloqué ».
    //    Email (70) + domaine sans schéma (40) = score 110 ≥ seuil (85).
    //    « https:// » + « @ » dans le même corps est rejeté 400 par le WAF.
    await client.page
      .getByPlaceholder("Votre message...")
      .fill("Écris-moi sur contact.e2e@exemple.com ou visite exemple.com");
    await client.page.getByRole("button", { name: "Envoyer" }).click();
    await expect(client.page.getByText(/Contact bloqué/)).toBeVisible();
  } finally {
    await client.context.close();
    await provider.context.close();
  }
});
