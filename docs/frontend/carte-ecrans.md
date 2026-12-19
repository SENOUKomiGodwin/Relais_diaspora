# Carte des écrans — Relais Diaspora (front PWA)

État après la phase **F1** (socle API + authentification réelle). Une ligne par
page de `frontend/src/pages/`. Routes issues de `src/App.tsx`, endpoints issus de
`docs/api/openapi.yaml` (chemins relatifs à `/api/v1`).

États : **branché** (appelle la vraie API), **partiel** (auth/session réels mais
données encore fictives), **données factices** (aucun appel API), **statique**.

Phases : **F1** = socle/auth ✅ · **F1b** = demandes et offres · **F2** =
mission/chat/paiement · **F3** = back-office/appel/PWA hors connexion ·
**S** = module sans équivalent API (non réalisé côté back).

## Pages publiques et authentification

| Fichier | Route | Rôle | Endpoints nécessaires | État | Phase | Écarts |
|---|---|---|---|---|---|---|
| `Welcome.tsx` | `/` | public | `POST /auth/login` (étape 1, formulaire desktop) | partiel | F1 | Login desktop branché ; CTA mobiles renvoient vers `/connexion` |
| `AuthPage.tsx` | `/connexion`, `/inscription` | public | `POST /auth/login` ; `POST /auth/register` (client) ; `POST /auth/register` (intervenant → `/inscription-prestataire`) | branché | F1 | `full_name` et `zone` supprimés du formulaire (hors contrat) ; `kind` choisi à l'étape suivante |
| `Otp.tsx` | `/verification` | public | `POST /auth/login` (étape 2 avec `otp`) ; renvoi = rappel étape 1 | branché | F1/F1c | 422 `errors.otp` → « Code invalide ou expiré », cases vidées + focus ; 401 = étape 1 seule ; pas d'endpoint de renvoi dédié (relance d'étape 1, 429 géré) |
| `RegisterProvider.tsx` | `/inscription-prestataire` | public | `POST /auth/register` avec `role=intervenant` + `kind` | branché | F1 | Pièce d'identité et zone d'intervention **sans endpoint** → à collecter côté back-office (besoin API) |
| `ProviderPending.tsx` | `/compte-en-attente` | intervenant non validé | `GET /me` (`validation_status` via la session) | branché | F1c | `en_attente` et `refuse` mènent au même écran (texte adapté) ; bouton « Actualiser mon statut » = `refreshMe` |
| `Forbidden.tsx` | `/403` | tous | — | statique | F1 | — |
| `ForgotPassword.tsx` | `/mot-de-passe-oublie` | public | **aucun endpoint** de réinitialisation | données factices | S | **Hors périmètre** — besoin API : flux de reset (OTP ou lien) |

## Pages métier — client

| Fichier | Route | Rôle | Endpoints nécessaires | État | Phase | Écarts |
|---|---|---|---|---|---|---|
| `ClientHome.tsx` | `/accueil` | client, intervenant | `GET /requests` (client : ses demandes ; intervenant : ouvertes) ; `GET /missions` (aperçu) | branché | F1b | Accueil par rôle : raccourcis + aperçu des dernières demandes |
| `NewMission.tsx` | `/nouvelle-mission` | client | `POST /requests` (4 types, un schéma chacun) | branché | F1b | `address_private` obligatoire pour `maison`, affichée à l'intervenant seulement après acceptation d'offre ; `POST /me/chat-policy/accept` ne concerne QUE l'envoi de messages (428), pas la publication |
| `MyRequests.tsx` | `/mes-demandes` | client | `GET /requests` (filtres `type`, `status`, pagination) ; `POST /requests/{id}/cancel` via détail | branché | F1b | — |

## Pages métier — intervenant / mission

| Fichier | Route | Rôle | Endpoints nécessaires | État | Phase | Écarts |
|---|---|---|---|---|---|---|
| `RequestList.tsx` | `/demandes` | intervenant | `GET /requests` (demandes `publiee`, filtre `type`) | branché | F1b | `address_private` jamais affichée avant attribution |
| `RequestDetail.tsx` | `/demande/:id` | client, intervenant | `GET /requests/{id}` ; `GET /requests/{id}/offers` ; `POST /requests/{id}/offers/{offerId}/accept` ; `POST /requests/{id}/cancel` | branché | F1b | Étapes de la mission : `GET /missions/{id}` (pas de route `/steps`) ; offres vides = 200 liste vide |
| `MakeOffer.tsx` | `/demande/:id/offres` | intervenant | `POST /requests/{id}/offers` ; `GET /requests/{id}` | branché | F1b | 409 (offre déjà déposée / demande fermée), 403, 422 plafond prix (course), 429 gérés |
| `MissionDetail.tsx` | `/missions/:id` (+ `/chantiers/:id` → même page) | client, intervenant | `GET /missions/{id}` (étapes + `payment` inclus) ; `POST /missions/{id}/cancel` ; `POST /missions/{id}/delivery-code` (client, `en_route`) ; `POST /missions/{id}/steps` (intervenant, multipart + preuves) ; `GET /files/{id}` (preuves authentifiées) ; Reverb `mission.{id}` | branché | F2 | Code de remise affiché une seule fois ; frise = machine à états `GET /missions/{id}.steps` ; client annule depuis `attribuee` ; intervenant déclare `en_cours`/`preuve_deposee`/`en_route` |
| `ConstructionTracking.tsx` | — | — | — | **fusionné** | F2 | **Page supprimée** : l'API n'expose ni jalons chiffrés ni photos de chantier — la vue construction est `MissionDetail` (route `/chantiers/:id` conservée en alias) |
| `MissionChat.tsx` | `/missions/:id/chat` | client, intervenant | `GET /missions/{id}/messages` (pagination 20/page) ; `POST /missions/{id}/messages` ; `POST /me/chat-policy/accept` ; Reverb `private-mission.{id}` (événements `message.sent`, `mission.status_changed`) via Echo + `POST /broadcasting/auth` | branché | F2 | 428 → encart « J'accepte la politique » puis renvoi ; 422 coordonnées bloquées ; 409 chat fermé ; `was_masked` affiché ; repli GET si WebSocket indisponible |
| `AudioCall.tsx` | `/missions/:id/audio-call` | client, intervenant | `POST /missions/{id}/call-token` (`{token, url, room, expires_in}`) ; LiveKit `Room` (livekit-client) ; Reverb `call.requested` sur `private-mission.{id}` | branché | F3 | Reconnexion auto sur `call.requested` ; micro/couverture speaker ; droits média gérés par le navigateur |
| `DeliveryValidation.tsx` | `/missions/:id/validation-livraison` | client, intervenant | `POST /missions/{id}/delivery-code/validate` (intervenant, code 6 chiffres) ; client = notice + lien fiche mission | branché | F2 | Pas de `GET …/delivery-code` : le code n'est jamais relisible ; 422 code faux/expiré, 429 quota (code invalidé), 409 hors `en_route` |
| `OfflineMissions.tsx` | `/mission-offline/:id` | intervenant | `GET /missions` (en ligne) ; repli sur le cache `localStorage` (hors connexion) | branché | F3 | **Lecture seule** : aucune file d'écriture ni synchronisation ; jamais de preuves, codes de remise, `/auth` ni `/payments` en cache |

## Pages paiement et compte

| Fichier | Route | Rôle | Endpoints nécessaires | État | Phase | Écarts |
|---|---|---|---|---|---|---|
| `Wallet.tsx` | `/portefeuille` | client, intervenant | **hors périmètre** : pas de `GET /payments` (liste) ; le paiement d'une mission vient du champ `payment` de `GET /missions/{id}` | données factices | S | Page hors périmètre — à retirer ou refondre sur `Mission.payment` |
| `Payment.tsx` | `/missions/:id/paiement` | client, intervenant | `GET /missions/{id}` → `payment` ; `GET /payments/{id}` ; `POST /payments` (`Idempotency-Key` obligatoire) ; `POST /payments/{id}/otp` ; `POST /payments/{id}/confirm` ; Reverb `mission.{id}` | branché | F2 | Client : initie le paiement puis confirme la remise (`sequestre` + `livree`) par OTP ; intervenant confirme la réception (`attente_confirmation`) ; clé d'idempotence stable par page |
| `PaymentMethods.tsx` | `/moyen-de-paiement` | client | **aucun endpoint** (moyens de paiement non gérés par l'API) | données factices | S | **Hors périmètre** — module S : PSP factice côté back |
| `Receipt.tsx` | `/missions/:id/recu` | client, intervenant | `GET /missions/{id}` → `payment.id` ; `GET /payments/{id}/receipt` (JSON, 409 avant `cloture`) | branché | F2 | Reçu = JSON (pas de PDF) ; écran « pas encore disponible » sur 409 |
| `ReportProblem.tsx` | `/missions/:id/report-problem` | client, intervenant | `POST /payments/{id}/dispute` (litige, motif libre ≤ 2000) ; `GET /missions/{id}` → `payment.id` | branché | F2 | Pas de signalement hors paiement ; 409 litige déjà ouvert, 422 motif bloqué par la détection |
| `Profile.tsx` | `/profil` | tous connectés | `GET /me` (pseudo, rôle, statut, `validation_status`, `kind` — **ni e-mail ni téléphone**) ; `DELETE /me` ; `POST /auth/logout` ✅ | branché | F1c | Bandeau « compte restreint » si `restricted_until` dans le futur |
| `Notifications.tsx` | `/notifications` | tous | **aucun endpoint** de notifications | données factices | S | **Hors périmètre** — module S non réalisé (ni table ni endpoint) |

## Pages back-office et divers

| Fichier | Route | Rôle | Endpoints nécessaires | État | Phase | Écarts |
|---|---|---|---|---|---|---|
| `AdminDashboard.tsx` | `/responsable` | responsable, admin | `GET /backoffice/providers` (+ `POST …/{id}/validate`) ; `GET /backoffice/alerts` (+ `POST …/{id}/handle`) ; `GET /backoffice/disputes` (+ `POST …/{id}/decide`) ; `POST /backoffice/users/{id}/restriction` | branché | F3 | 3 onglets réels (Comptes/Alertes/Litiges) ; validation intervenant, traitement d'alerte, décision de litige, restriction/lever de compte ; l'onglet « Journal » factice a été retiré (pas d'endpoint) |
| `SystemStates.tsx` | ~~`/etats-systeme`~~ | — | — | **retiré** | F3 | **Route supprimée de `App.tsx`** : `GET /health` seul existe côté contrat, rien de réel à afficher (fichier conservé) |
| `Help.tsx` | `/aide` | tous | — | statique | — | Contenu éditorial, pas d'API |

## Synthèse

- **Branchées (F1)** : Welcome (login), AuthPage, Otp, RegisterProvider + session/gardes.
- **Branchées (F1b)** : ClientHome, NewMission, MyRequests, RequestList,
  RequestDetail, MakeOffer.
- **Branchées (F1c)** : ProviderPending, Profile — session et gardes
  adossées à `GET /me` (`validation_status`, `restricted_until`), plus de
  sonde `GET /requests` ; le jeton seul est persisté.
- **Branchées (F2)** : MissionDetail (+ `/chantiers/:id` fusionné,
  `ConstructionTracking.tsx` supprimé), MissionChat (messages + politique
  428 + Reverb), DeliveryValidation (code client / validation intervenant),
  Payment (initiation `Idempotency-Key` + OTP), Receipt (JSON, 409 géré),
  ReportProblem (litige `POST /payments/{id}/dispute`). Temps réel :
  `laravel-echo` + `pusher-js` sur `private-mission.{id}` (Reverb via
  Nginx `/app/`, auth `POST /api/v1/broadcasting/auth`).
- **Branchées (F3)** : AdminDashboard (Comptes/Alertes/Litiges sur les
  endpoints `/backoffice`), AudioCall (`call-token` LiveKit +
  `livekit-client` + événement `call.requested`), OfflineMissions
  (lecture seule, `GET /missions` + cache localStorage).
  `SystemStates` retirée de la navigation (hors périmètre confirmé).
- **Tests E2E (Playwright)** : `frontend/e2e/parcours.spec.ts` — parcours
  complet demande → offre → acceptation → mission → chat (politique 428 +
  message bloqué 422) contre la pile Docker réelle ; comptes jetables
  créés par `e2e/global-setup.ts` (inscription + OTP + validation
  back-office), `npm run test:e2e`.
- ** Partielles** : Welcome (login desktop seul).
- **Données factices restantes** : uniquement les pages **hors périmètre**
  (module S) listées ci-dessous — toutes les pages du contrat sont branchées.
- **Sans équivalent API (module S)** : `ForgotPassword`, `PaymentMethods`,
  `Notifications`, `Wallet`. (`ReportProblem` est branché : il couvre le
  litige de paiement, seul cas prévu par le contrat.)
- **2 pages ajoutées en F1** (non prévues dans les 27 d'origine) :
  `ProviderPending.tsx` (`/compte-en-attente`) et `Forbidden.tsx` (`/403`).

## Hors périmètre

Ces pages existent dans `frontend/src/pages/` (et leurs routes dans
`App.tsx`) mais sont **hors périmètre** : aucun endpoint du contrat ne les
reconnaît. Leurs liens ont été retirés de la navigation (sidebar, bottom
nav, menus, formulaires d'auth) ; les fichiers sont conservés pour une
phase ultérieure.

| Page | Route | Raison |
|---|---|---|
| `ForgotPassword.tsx` | `/mot-de-passe-oublie` | Pas de réinitialisation de mot de passe dans l'API (besoin : flux OTP ou lien) |
| `PaymentMethods.tsx` | `/moyen-de-paiement` | Aucun endpoint de moyens de paiement (PSP factice côté back) |
| `Notifications.tsx` | `/notifications` | Ni table ni endpoint de notifications (module S) ; Web Push = F15 non réalisé |
| `Wallet.tsx` | `/portefeuille` | Pas de `GET /payments` (liste) ; le paiement d'une mission vient du champ `payment` de `GET /missions/{id}` |
| `SystemStates.tsx` | ~~`/etats-systeme`~~ (route retirée en F3) | `GET /health` seul côté contrat — pas d'endpoint d'état détaillé |

## Besoins côté API identifiés en F1

1. `PublicUser` n'expose ni `email`, ni `phone`, ni `validation_status` →
  impossible d'afficher le profil complet ou de détecter « en attente » sans
  sonder `GET /requests` (403). **Résolu par B1** : `GET /me` expose
  `pseudo`, `role`, `status`, `validation_status`, `kind`,
  `chat_policy_accepted`, `restricted_until` — ni e-mail ni téléphone ; la
  sonde `GET /requests` pourra être remplacée dès fusion de B1.
2. Inscription intervenant : pas d'endpoint pour la **pièce d'identité** ni la
  **zone d'intervention** → à prévoir (upload `POST /files` ? champs sur
  `provider_profiles` ?).
3. Pas de réinitialisation de mot de passe (`/mot-de-passe-oublie`).
4. Pas de notifications, pas de moyens de paiement enregistrés, pas
  d'endpoint « signaler un problème » générique.
5. Renvoi d'OTP : pas de route dédiée — l'étape 1 de `/auth/login` la remplit
  (comportement assumé côté front, à confirmer côté back).
