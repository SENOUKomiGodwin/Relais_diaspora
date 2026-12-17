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
| `Otp.tsx` | `/verification` | public | `POST /auth/login` (étape 2 avec `otp`) ; renvoi = rappel étape 1 | branché | F1 | Pas d'endpoint de renvoi dédié — la relance d'étape 1 ré-émet l'OTP (429 géré) |
| `RegisterProvider.tsx` | `/inscription-prestataire` | public | `POST /auth/register` avec `role=intervenant` + `kind` | branché | F1 | Pièce d'identité et zone d'intervention **sans endpoint** → à collecter côté back-office (besoin API) |
| `ProviderPending.tsx` | `/compte-en-attente` | intervenant en attente | sonde `GET /requests` (403 = non validé) | partiel | F1 | `validation_status` absent de `PublicUser` — détection par sonde (besoin API : exposer le statut) |
| `Forbidden.tsx` | `/403` | tous | — | statique | F1 | — |
| `ForgotPassword.tsx` | `/mot-de-passe-oublie` | public | **aucun endpoint** de réinitialisation | données factices | S | Besoin API : flux de reset (OTP ou lien) |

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
| `MissionDetail.tsx` | `/missions/:id` | client, intervenant | `GET /missions/{id}` (étapes incluses) ; `POST /missions/{id}/cancel` ; `POST /missions/{id}/delivery-code[/validate]` | données factices | F2 | — |
| `ConstructionTracking.tsx` | — | client | `GET /missions/{id}` | données factices | F2 | **Pas une page séparée** : c'est l'affichage de `MissionDetail` pour une mission de type `construction` |
| `MissionChat.tsx` | `/missions/:id/chat` | client, intervenant | `GET /missions/{id}/messages` ; `POST /missions/{id}/messages` ; `POST /me/chat-policy/accept` ; WebSocket `/app` (canal `mission.{id}`) | données factices | F2 | Politique anti-contournement : acceptée avant le 1er MESSAGE seulement (428) ; `warnings` masqués |
| `AudioCall.tsx` | `/missions/:id/audio-call` | client, intervenant | `POST /missions/{id}/call-token` (jeton LiveKit) | données factices | F3 | Appel LiveKit réel à brancher |
| `DeliveryValidation.tsx` | `/missions/:id/validation-livraison` | client, intervenant | `POST /missions/{id}/delivery-code` (le CLIENT génère, code affiché une seule fois) ; `POST /missions/{id}/delivery-code/validate` (l'intervenant valide) | données factices | F2 | Pas de `GET …/delivery-code` : le code n'est jamais relisible |
| `OfflineMissions.tsx` | `/mission-offline/:id` | intervenant | `GET /missions` (lecture seule hors connexion) | données factices | F3 | Hors connexion = **lecture seule** des missions ; pas de file d'écriture ni de synchronisation |

## Pages paiement et compte

| Fichier | Route | Rôle | Endpoints nécessaires | État | Phase | Écarts |
|---|---|---|---|---|---|---|
| `Wallet.tsx` | `/portefeuille` | client, intervenant | **hors périmètre** : pas de `GET /payments` (liste) dans le contrat | données factices | S | Page à retirer ou à refondre quand un endpoint de liste existera |
| `Payment.tsx` | `/missions/:id/paiement` | client | `POST /payments` ; `POST /payments/{id}/otp` ; `POST /payments/{id}/confirm` | données factices | F2 | — |
| `PaymentMethods.tsx` | `/moyen-de-paiement` | client | **aucun endpoint** (moyens de paiement non gérés par l'API) | données factices | S | Module S : PSP factice côté back |
| `Receipt.tsx` | `/missions/:id/recu` | client, intervenant | `GET /payments/{id}/receipt` ou `GET /files/{id}` | données factices | F2 | — |
| `ReportProblem.tsx` | `/missions/:id/report-problem` | client, intervenant | `POST /payments/{id}/dispute` (litige) ; pas de signalement générique | données factices | F2 | Endpoint « signaler un problème » hors paiement absent du contrat |
| `Profile.tsx` | `/profil` | tous connectés | `GET /me` (pseudo, rôle, statut, `validation_status`, `kind`, `chat_policy_accepted`, `restricted_until` — **ni e-mail ni téléphone**) ; `DELETE /me` (anonymisation) ; `POST /auth/logout` ✅ | partiel | F1b | Le profil n'affiche que pseudo / rôle / statut — rien d'autre n'est exposé par `GET /me` |
| `Notifications.tsx` | `/notifications` | tous | **aucun endpoint** de notifications | données factices | S | Module S non réalisé (ni table ni endpoint) |

## Pages back-office et divers

| Fichier | Route | Rôle | Endpoints nécessaires | État | Phase | Écarts |
|---|---|---|---|---|---|---|
| `AdminDashboard.tsx` | `/responsable` | responsable, admin | `GET /backoffice/disputes` ; `POST /backoffice/disputes/{id}/decide` ; `POST /backoffice/providers/{id}/validate` ; `GET /backoffice/alerts` ; `POST /backoffice/alerts/{id}/handle` ; `POST /backoffice/users/{id}/restriction` | données factices | F3 | — |
| `SystemStates.tsx` | `/etats-systeme` | admin | `GET /health` seul côté contrat | données factices | F3 | Endpoint d'état détaillé absent (besoin API) |
| `Help.tsx` | `/aide` | tous | — | statique | — | Contenu éditorial, pas d'API |

## Synthèse

- **Branchées (F1)** : Welcome (login), AuthPage, Otp, RegisterProvider + session/gardes.
- **Branchées (F1b)** : ClientHome, NewMission, MyRequests, RequestList,
  RequestDetail, MakeOffer.
- ** Partielles** : ProviderPending (sonde 403 — `GET /me` arrive avec B1),
  Profile (logout réel, `GET /me` pour pseudo/rôle/statut).
- **Données factices** : **21 pages** avant F1b (le décompte précédent de 17
  oubliait `ForgotPassword`, `ConstructionTracking` et autres) — dont 6
  branchées en F1b, **15 restantes** à répartir entre **F2** (missions,
  chat, paiement, livraison), **F3** (back-office, appel, hors connexion)
  et **S** (sans équivalent API).
- **Sans équivalent API (module S)** : `ForgotPassword`, `PaymentMethods`,
  `Notifications`, fin du flux `ReportProblem` hors litige de paiement.
- **2 pages ajoutées en F1** (non prévues dans les 27 d'origine) :
  `ProviderPending.tsx` (`/compte-en-attente`) et `Forbidden.tsx` (`/403`).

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
