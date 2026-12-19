# Tests de bout en bout (Playwright)

Deux parcours E2E critiques, exécutés contre la **pile Docker réelle**
(`docker compose up -d`), avec de vrais comptes jetables créés à chaque
run par `e2e/global-setup.ts` (inscription → OTP lu dans les logs `api`
→ validation back-office du provider). Les comptes de démonstration ne
sont jamais utilisés : les détections de contenu (blocage 422 →
restriction après 3 occurrences) ne les salissent donc pas.

## Lancement

```bash
cd frontend
docker compose -f ../docker-compose.yml up -d   # pile requise (API + nginx + PSP)
npm run test:e2e                                # = playwright test
```

Prérequis : `APP_ENV=local` (les OTP ne sont journalisés qu'en local) et
le service `psp-simulator` actif (webhooks `funds_received` / `payout_sent`).

## Parcours 1 — `e2e/course-complete.spec.ts` (~1 min 10)

Le parcours complet de la plateforme, 100 % par l'interface :

1. Le client publie une demande de **course** (formulaire complet :
   articles, lieux, budget, délai).
2. L'intervenant validé voit la demande et dépose une **offre**.
3. Le client **accepte** → mission créée.
4. L'intervenant déclare les étapes : **en cours**, **preuve déposée**
   (vraie image PNG envoyée en multipart), **en route**.
5. Le client **génère le code de remise** (affichage unique).
6. L'intervenant saisit le code → mission **livrée**.
7. Le client lance le **paiement** ; le simulateur PSP envoie son
   webhook → fonds **séquestrés**.
8. Le client confirme la remise par **OTP** → versement envoyé.
9. L'intervenant confirme la réception par **OTP** → paiement **clôturé**.
10. Le **reçu** s'affiche (référence, payeur, montant, dates).

Les OTP de paiement sont lus dans `docker compose logs api`
(`lastPaymentOtp()` dans `e2e/helpers.ts`), comme les scripts `smoke-*`.

**Ce qu'il prouve** : le circuit métier de bout en bout fonctionne contre
l'API réelle — machine à états mission, preuves authentifiées, code de
remise à usage unique, paiement idempotent + OTP des deux parties,
webhook PSP, reçu. Durée : ~1 min 10 de test (+ ~35 s de `global-setup`).

## Parcours 2 — `e2e/message-bloque.spec.ts` (~6 s)

La mission est préparée **par API** (demande → offre → acceptation, trois
appels) pour rester rapide ; seul le chat passe par l'interface :

1. Premier envoi → **428** → encart « J'accepte la politique ».
2. Message avec un **numéro de téléphone** → envoyé mais **masqué**
   (« [numéro masqué] »), badge « Coordonnées masquées » et
   avertissement « numéro de téléphone masqué(s) » visibles.
3. Message légitime avec **prix et quantité** (« 2 sacs … 5000 FCFA »)
   → passe tel quel, aucun masquage (un seul badge « Coordonnées
   masquées » sur la page).

**Ce qu'il prouve** : la politique du chat (428), la détection de
coordonnées (masquage ≥ seuil, sans blocage) et le fait qu'un contenu
commercial normal n'est pas altéré. Durée : ~6 s (+ setup commun).

## Durée totale et CI

`npm run test:e2e` ≈ **2 min 30** (global-setup ~35 s + parcours 1 ~1 min
10 + parcours 2 ~6 s) sur la pile locale.

**Décision : non ajoutés à la CI pour l'instant.** Ils exigent la pile
Docker complète (postgres, redis, api, reverb, nginx, livekit,
psp-simulator) démarrée dans le job — ~3-5 min de `docker compose up`
supplémentaires, des comptes seedés et `APP_ENV=local` pour lire les
OTP. Un tel job « nightly » ou manuel est préférable à chaque push ;
les tests Vitest (94) couvrent déjà la logique en CI. À réévaluer si un
environnement de staging stable existe.
