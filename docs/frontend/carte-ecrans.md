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
| `ClientHome.tsx` | `/accueil` | client, intervenant | `GET /missions` (client : missions en cours) ; `GET /requests` (intervenant : demandes ouvertes) | données factices | F1b | Accueil unique pour les deux rôles — prévoir variantes ou redirection par rôle |
| `NewMission.tsx` | `/nouvelle-mission` | client | `POST /requests` (+ `POST /me/chat-policy/accept` avant 1er message) | données factices | F1b | — |
| `MyRequests.tsx` | `/mes-demandes` | client | `GET /requests` (liste du client) | données factices | F1b | — |

## Pages métier — intervenant / mission

| Fichier | Route | Rôle | Endpoints nécessaires | État | Phase | Écarts |
|---|---|---|---|---|---|---|
| `RequestList.tsx` | `/liste-demande/:id` | intervenant | `GET /requests` (demandes ouvertes) ; `GET /requests/{id}/offers` | données factices | F1b | — |
| `RequestDetail.tsx` | `/demande/:id` | intervenant | `GET /requests/{id}` | données factices | F1b | — |
| `MakeOffer.tsx` | `/demande/:id/offres` | intervenant | `POST /requests/{id}/offers` ; `GET /requests/{id}` | données factices | F1b | — |
| `MissionDetail.tsx` | `/missions/:id` | client, intervenant | `GET /missions/{id}` ; `POST /missions/{id}/cancel` | données factices | F2 | — |
| `ConstructionTracking.tsx` | `/chantiers/:id` | client | `GET /missions/{id}/steps` | données factices | F2 | — |
| `MissionChat.tsx` | `/missions/:id/chat` | client, intervenant | `GET /missions/{id}/messages` ; `POST /missions/{id}/messages` ; `POST /me/chat-policy/accept` ; WebSocket `/app` (canal `mission.{id}`) | données factices | F2 | Politique anti-contournement : accepter avant le 1er message (428) ; masquer `warnings` |
| `AudioCall.tsx` | `/missions/:id/audio-call` | client, intervenant | `POST /missions/{id}/call-token` (jeton LiveKit) | données factices | F3 | Appel LiveKit réel à brancher |
| `DeliveryValidation.tsx` | `/missions/:id/validation-livraison` | client, intervenant | `GET /missions/{id}/delivery-code` ; `POST /missions/{id}/delivery-code/validate` | données factices | F2 | — |
| `OfflineMissions.tsx` | `/mission-offline/:id` | intervenant | file locale + `POST /missions/{id}/steps` à la reconnexion | données factices | F3 | Synchronisation hors connexion à concevoir |

## Pages paiement et compte

| Fichier | Route | Rôle | Endpoints nécessaires | État | Phase | Écarts |
|---|---|---|---|---|---|---|
| `Wallet.tsx` | `/portefeuille` | client, intervenant | `GET /payments` | données factices | F2 | — |
| `Payment.tsx` | `/missions/:id/paiement` | client | `POST /payments` ; `POST /payments/{id}/otp` ; `POST /payments/{id}/confirm` | données factices | F2 | — |
| `PaymentMethods.tsx` | `/moyen-de-paiement` | client | **aucun endpoint** (moyens de paiement non gérés par l'API) | données factices | S | Module S : PSP factice côté back |
| `Receipt.tsx` | `/missions/:id/recu` | client, intervenant | `GET /payments/{id}/receipt` ou `GET /files/{id}` | données factices | F2 | — |
| `ReportProblem.tsx` | `/missions/:id/report-problem` | client, intervenant | `POST /payments/{id}/dispute` (litige) ; pas de signalement générique | données factices | F2 | Endpoint « signaler un problème » hors paiement absent du contrat |
| `Profile.tsx` | `/profil` | tous connectés | `GET /me` (absent : seuls `DELETE /me` et le `user` du login existent) ; `DELETE /me` (anonymisation) ; `POST /auth/logout` ✅ | partiel | F1b | `GET /me` inexistant — le front ne connaît que `{id, pseudo, role}` ; besoin API |
| `Notifications.tsx` | `/notifications` | tous | **aucun endpoint** de notifications | données factices | S | Module S non réalisé (ni table ni endpoint) |

## Pages back-office et divers

| Fichier | Route | Rôle | Endpoints nécessaires | État | Phase | Écarts |
|---|---|---|---|---|---|---|
| `AdminDashboard.tsx` | `/responsable` | responsable, admin | `GET /backoffice/disputes` ; `POST /backoffice/disputes/{id}/decide` ; `POST /backoffice/providers/{id}/validate` ; `GET /backoffice/alerts` ; `POST /backoffice/alerts/{id}/handle` ; `POST /backoffice/users/{id}/restriction` | données factices | F3 | — |
| `SystemStates.tsx` | `/etats-systeme` | admin | `GET /health` seul côté contrat | données factices | F3 | Endpoint d'état détaillé absent (besoin API) |
| `Help.tsx` | `/aide` | tous | — | statique | — | Contenu éditorial, pas d'API |

## Synthèse

- **Branchées (F1)** : Welcome (login), AuthPage, Otp, RegisterProvider + session/gardes.
- ** Partielles** : ProviderPending (sonde 403), Profile (logout réel, reste fictif).
- **Données factices** : 17 pages — à répartir entre **F1b** (demandes/offres),
  **F2** (missions, chat, paiement, livraison), **F3** (back-office, appel, hors
  connexion).
- **Sans équivalent API (module S)** : `ForgotPassword`, `PaymentMethods`,
  `Notifications`, fin du flux `ReportProblem` hors litige de paiement.
- **2 pages ajoutées en F1** (non prévues dans les 27 d'origine) :
  `ProviderPending.tsx` (`/compte-en-attente`) et `Forbidden.tsx` (`/403`).

## Besoins côté API identifiés en F1

1. `PublicUser` n'expose ni `email`, ni `phone`, ni `validation_status` →
  impossible d'afficher le profil complet ou de détecter « en attente » sans
  sonder `GET /requests` (403). Suggestion : `GET /me` + champ
  `validation_status`.
2. Inscription intervenant : pas d'endpoint pour la **pièce d'identité** ni la
  **zone d'intervention** → à prévoir (upload `POST /files` ? champs sur
  `provider_profiles` ?).
3. Pas de réinitialisation de mot de passe (`/mot-de-passe-oublie`).
4. Pas de notifications, pas de moyens de paiement enregistrés, pas
  d'endpoint « signaler un problème » générique.
5. Renvoi d'OTP : pas de route dédiée — l'étape 1 de `/auth/login` la remplit
  (comportement assumé côté front, à confirmer côté back).
