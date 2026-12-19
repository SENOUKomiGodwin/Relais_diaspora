import { expect, test } from "@playwright/test";
import { apiCall, newAuthedPage, tokenFor } from "./helpers";

/**
 * Parcours E2E « message bloqué » (F4) — modération du chat :
 *
 *   sur une mission existante (créée par API pour rester rapide) :
 *   1. premier envoi → 428 → encart « J'accepte la politique » ;
 *   2. message avec numéro de téléphone → envoyé mais MASQUÉ
 *      (« [numéro masqué] ») + avertissement « numéro de téléphone
 *      masqué(s) » visible ;
 *   3. message légitime avec prix et quantité → passe tel quel,
 *      sans masquage.
 *
 * La mission est préparée par API (demande → offre → acceptation)
 * avec les comptes jetables du global-setup ; seul le chat passe
 * par l'interface.
 */

test("chat : politique 428, téléphone masqué, message légitime accepté", async ({
  browser,
}) => {
  const stamp = Date.now().toString(36);
  const clientToken = tokenFor("e2e_client");
  const providerToken = tokenFor("e2e_livreur");

  // — Préparation API : demande de course → offre → acceptation —
  const created = await apiCall<{ data?: { id?: string } }>(
    clientToken,
    "POST",
    "/requests",
    {
      type: "course",
      title: `Chat E2E ${stamp}`,
      description: "Mission de test pour le chat, à ignorer.",
      location_public: "Lomé, E2E",
      budget_max_xof: 20000,
      details: { pickup_place: "Marché test", delivery_place: "Domicile test" },
      items: [{ label: "Riz 25kg", quantity: 1, unit_price_max_xof: 15000 }],
    },
  );
  expect(created.status).toBe(201);
  const requestId = created.json.data!.id!;

  const offer = await apiCall<{ data?: { id?: string } }>(
    providerToken,
    "POST",
    `/requests/${requestId}/offers`,
    { price_xof: 15000, delay_hours: 24, message: "Offre E2E" },
  );
  expect(offer.status).toBe(201);
  const offerId = offer.json.data!.id!;

  const accepted = await apiCall<{ data?: { id?: string } }>(
    clientToken,
    "POST",
    `/requests/${requestId}/offers/${offerId}/accept`,
  );
  expect(accepted.status).toBe(201);
  const missionId = accepted.json.data!.id!;

  // — Interface : chat de la mission —
  const client = await newAuthedPage(browser, "e2e_client");
  try {
    await client.page.goto(`/missions/${missionId}/chat`);
    const input = client.page.getByPlaceholder("Votre message...");
    const send = client.page.getByRole("button", { name: "Envoyer" });

    // 1. Premier envoi → 428 → politique à accepter (brouillon conservé).
    await input.fill("Bonjour, premiers échanges.");
    await send.click();
    const acceptPolicy = client.page.getByRole("button", { name: "J'accepte la politique" });
    await expect(acceptPolicy).toBeVisible();
    await acceptPolicy.click();
    await expect(acceptPolicy).toBeHidden();
    await send.click();
    await expect(client.page.getByText("Bonjour, premiers échanges.")).toBeVisible();

    // 2. Numéro de téléphone → masqué + avertissement (message envoyé).
    await input.fill("Mon numéro est le +228 90 12 34 56, appelez-moi.");
    await send.click();
    await expect(client.page.getByText("[numéro masqué]")).toBeVisible();
    await expect(client.page.getByText(/numéro de téléphone masqué/)).toBeVisible();
    await expect(client.page.getByText("Coordonnées masquées")).toBeVisible();

    // 3. Message légitime avec prix et quantité → passe tel quel.
    await input.fill("D'accord, 2 sacs de riz à 5000 FCFA chacun, je confirme.");
    await send.click();
    await expect(
      client.page.getByText("D'accord, 2 sacs de riz à 5000 FCFA chacun, je confirme."),
    ).toBeVisible();
    // Un seul message masqué : le badge n'apparaît que sur le téléphone.
    await expect(client.page.getByText("Coordonnées masquées")).toHaveCount(1);
  } finally {
    await client.context.close();
  }
});
