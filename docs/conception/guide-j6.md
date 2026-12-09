# Guide J6 — paiement avec séquestre simulé, webhooks et litiges

Ce document explique le chemin exact d'un paiement, du clic du
client à la clôture, fichier par fichier, avec le « pourquoi » de
chaque couche — même organisation que `guide-j3.md` à `guide-j5.md`.

## Vue d'ensemble

```
Client                          API (Laravel)              PSP (simulateur)
  │ POST /payments (Idempotency-Key)
  │ ──────────────────────────────► StorePaymentController
  │                                 └─ InitiatePayment
  │                                      initie → attente_fonds
  │                                      POST /payments (HTTP)
  │ ◄──────────────────────────────────── 202 + psp_reference
  │
  │ (le client paie « en vrai » : simulé)
  │                                 ◄── webhook funds_received (HMAC)
  │                                 ProcessPspWebhook
  │                                      attente_fonds → sequestre
  │                                      + ledger funds_received
  │
  │ POST /payments/{id}/otp  (client, mission livree)
  │ POST /payments/{id}/confirm {otp}
  │ ──────────────────────────────► ConfirmPayment
  │                                      sequestre → versement_envoye
  │                                      POST /payout (HTTP)
  │ ◄──────────────────────────────────── 202
  │                                 ◄── webhook payout_sent (HMAC)
  │                                      versement_envoye → attente_confirmation
  │                                      + confirmation_deadline_at
  │
  │ POST /payments/{id}/otp  (intervenant)
  │ POST /payments/{id}/confirm {otp}
  │ ──────────────────────────────► ConfirmPayment
  │                                      attente_confirmation → cloture
  │                                      + ledger payout
  │                                      mission livree → confirmee
  │ GET /payments/{id}/receipt → 200 (cloture uniquement)
```

Litige possible depuis `sequestre` (client) et `attente_confirmation`
(client ou intervenant) : `POST /payments/{id}/dispute` → `litige`,
tranché par le back-office (`release` → `cloture`, `refund` →
`rembourse`) avec commentaire obligatoire audité.

---

## Action 1 — Initier le paiement

`POST /api/v1/payments` + en-tête `Idempotency-Key`

1. **`routes/api.php`** — `auth:sanctum` + `role:client` +
   `throttle:payments` (10/min/utilisateur).
2. **`app/Http/Requests/Payments/StorePaymentPayload.php`** —
   `mission_id` uuid requis ; l'en-tête `Idempotency-Key` est
   vérifié dans `withValidator` (absente ou > 100 caractères → 422).
   **Le montant n'est JAMAIS lu depuis la requête.**
3. **`app/Http/Controllers/Payments/StorePaymentController.php`** —
   charge la mission (404), `authorize('create')`, délègue à
   `InitiatePayment`, répond **201** (création) ou **200** (rejeu
   idempotent, même charge).
4. **`app/Policies/PaymentPolicy.php`** — `create` : l'utilisateur
   est le `client_id` de la mission (403 sinon).
5. **`app/Domains/Payment/Application/InitiatePayment.php`** —
   - d'abord la clé : `payments.idempotency_key` UNIQUE — un
     rejeu (y compris simultané, rattrapé par la contrainte)
     renvoie le MÊME paiement sans aucun effet ;
   - mission payable tant qu'elle n'est ni `annulee` ni
     `confirmee` (409 sinon) ;
   - un seul paiement ACTIF par mission (index unique partiel
     `one_active_payment_per_mission`, 409 sinon) ;
   - `amount_xof` = `mission.offer.price_xof` ;
   - création `initie` puis transition `initie → attente_fonds`
     après l'appel `PspClient::requestFunds()` (POST
     `{simulator}/payments`). Sans simulateur configuré
     (`PSP_SIMULATOR_URL` vide), le paiement reste
     `attente_fonds` — les tests injectent les webhooks.

## Action 2 — Webhooks du PSP

`POST /api/v1/webhooks/psp` — **public** (pas de jeton),
`throttle:webhooks` (60/min/IP).

1. **`app/Http/Controllers/Webhooks/ProcessPspWebhookController.php`** —
   passe la requête brute à `ProcessPspWebhook`, répond 200
   `{received, duplicate}`.
2. **`app/Domains/Payment/Application/ProcessPspWebhook.php`** —
   - `X-Signature` = HMAC-SHA256 de `X-Timestamp + "." + corps_brut`
     avec `PSP_WEBHOOK_SECRET`, `hash_equals` ; timestamp ±5 min ;
     invalide → **401, rien n'est écrit** ;
   - le corps est validé (`event_id`, `type` ∈ funds_received /
     payout_sent / failed, `payload`) → 422 sinon ;
   - `payment_id` est résolu AVANT insertion : inconnu →
     `payment_id` NULL (la FK ne peut pas être violée) ;
   - insertion `webhook_events` dans une **transaction imbriquée**
     (savepoint) : `event_id` déjà vu → 23505 → **200 doublon**
     sans effet, sans avorter la transaction englobante ;
   - transition via `PaymentStateMachine` sous `lockForUpdate` :
     `funds_received` → `sequestre` (+ journal `funds_received`),
     `failed` → `echoue`, `payout_sent` → `attente_confirmation`
     (+ `confirmation_deadline_at` = now + `dispute.delay_hours`) ;
   - transition impossible → événement enregistré avec
     `processed_at`, **statut inchangé** (décision « à confirmer »).

## Action 3 — OTP et confirmations

`POST /payments/{id}/otp` puis `POST /payments/{id}/confirm`

1. **`app/Domains/Payment/Application/PaymentOtp.php`** — OTP à 6
   chiffres par **paiement et par finalité** : `release` (client,
   état `sequestre`) ou `receipt` (intervenant, état
   `attente_confirmation`). Hash bcrypt dans le cache (Redis en
   prod, `array` en test), TTL `otp.ttl_minutes` (5 min), usage
   unique, jamais renvoyé par l'API — loggé en local/testing
   comme `OtpService`.
2. **`app/Http/Controllers/Payments/IssuePaymentOtpController.php`** —
   202 ; 409 si l'état n'attend aucune confirmation, 403 mauvais
   rôle (`PaymentOtp::purposeFor` vérifie client/intervenant).
3. **`app/Domains/Payment/Application/ConfirmPayment.php`** —
   l'OTP est vérifié (et consommé) AVANT la transaction, puis :
   - `sequestre` + client + mission `livree` →
     `versement_envoye` + `client_confirmed_at` +
     `payout_reference` générée ; APRÈS commit,
     `PspClient::requestPayout()` ordonne le versement au
     simulateur (sa réponse `payout_sent` reviendra par webhook) ;
   - `attente_confirmation` + intervenant → `cloture` +
     `provider_confirmed_at` + journal `payout`, puis
     `SettleMission` confirme la mission.
4. **`app/Domains/Payment/Application/SettleMission.php`** —
   `livree → confirmee` via le canal `payment` de
   `MissionStateMachine` (SEUL chemin de cette transition), étape
   `confirmee` + `MissionStatusChanged` après commit.

**`cloture` n'est jamais directe** : ni `initie`, ni `attente_fonds`,
ni `sequestre`, ni `versement_envoye`, ni `litige` n'y mènent sans
OTP double ou décision responsable — testé (`PaymentFlowTest`).

## Action 4 — Litige

`POST /payments/{id}/dispute` `{reason}`

1. **`app/Domains/Payment/Application/OpenDispute.php`** —
   le motif passe par `ContactGuard` AVANT la transaction
   (`source_type = dispute`, masquage + `warnings`, block → 422,
   journalisation sans original). En base : client depuis
   `sequestre`, client ou intervenant depuis
   `attente_confirmation` ; un litige par paiement (409 sinon).
   Transition `→ litige` sous `lockForUpdate`.
2. **`app/Domains/Payment/Application/CheckPaymentDeadlines.php`** —
   tâche planifiée horaire (`routes/console.php`) : paiement en
   `attente_confirmation` au-delà de `confirmation_deadline_at` →
   alerte `litige` (reason CHECK étendu, `alerts.payment_id` pour
   l'idempotence). Une alerte par paiement.
3. **`app/Domains/Payment/Application/DecideDispute.php`** —
   back-office (`role:responsable,admin`) : `release` →
   `litige → cloture` (+ journal `payout` + `SettleMission`) ;
   `refund` → `litige → rembourse` (+ journal `refund`).
   Commentaire obligatoire, tracé dans `disputes` ET
   `audit_logs` (`dispute.release` / `dispute.refund`).

## Action 5 — Reçu

`GET /payments/{id}/receipt` — **409 tant que le paiement n'est
pas `cloture`**. `PaymentReceiptResource` : référence PSP,
montant XOF, dates de confirmation, parties via
`PublicUserResource` (jamais de coordonnées).

## Le journal (`ledger_entries`)

`app/Domains/Payment/Application/Ledger.php` — chaque mouvement
est DEUX lignes équilibrées dans la même transaction que le
changement de statut :

| reason            | débit     | crédit    |
|-------------------|-----------|-----------|
| `funds_received`  | client    | escrow    |
| `payout`          | escrow    | provider  |
| `refund`          | escrow    | client    |

Le trigger `ledger_entries_no_update/no_delete` (migration J1)
interdit toute mutation — testé en SQL. Pour un paiement
`cloture` ou `rembourse`, Σ débits = Σ crédits (test dédié).

## Le simulateur (`psp-simulator/`)

Service PHP 8.4 sans framework, un seul fichier `index.php` servi
par `php -S`, réseau `app` uniquement, **aucun port publié**,
utilisateur non-root, secret par variable d'environnement.

- `POST /payments` {payment_id, amount_xof} → 202 puis webhook
  `funds_received` signé (scénario `PSP_SCENARIO`) ;
- `POST /payout` → 202 puis webhook `payout_sent` signé ;
- `GET /healthz` → sonde.

Quatre scénarios (paramètre `scenario` du corps ou `PSP_SCENARIO`) :
`success`, `failed`, `delayed` (`PSP_DELAY_SECONDS`), `replay`
(même `event_id` deux fois — le backend doit l'ignorer).

Signature identique à la vraie intégration : `X-Signature` =
HMAC-SHA256 de `timestamp.corps_brut`, `X-Timestamp` = unix time.

> **Production** : conserver l'argent de tiers (séquestre) est une
> activité réglementée — un vrai déploiement passerait par un
> acteur de paiement agréé, pas par ce simulateur.

## Fichiers

```
backend/app/Domains/Payment/
  Domain/{PaymentStatus,PaymentStateMachine}.php
  Application/{InitiatePayment,ConfirmPayment,PaymentOtp,PspClient,
               Ledger,OpenDispute,DecideDispute,SettleMission,
               ProcessPspWebhook,CheckPaymentDeadlines,PaymentConfig}.php
backend/app/Http/Controllers/
  Payments/{StorePayment,ShowPayment,IssuePaymentOtp,ConfirmPayment,
            OpenDispute,ShowPaymentReceipt}Controller.php
  Webhooks/ProcessPspWebhookController.php
  Backoffice/{IndexDisputes,DecideDispute}Controller.php
backend/app/Http/Requests/{Payments/*,Backoffice/{DecideDisputePayload,ListDisputesPayload}}.php
backend/app/Http/Resources/{PaymentResource,PaymentReceiptResource,DisputeResource}.php
backend/app/Policies/PaymentPolicy.php
backend/app/Models/{Payment,LedgerEntry,WebhookEvent,Dispute}.php
psp-simulator/{Dockerfile,index.php}
database/migrations/2026_12_20_000001_extend_payment_alerts.php
tests/Feature/Payments/{InitiatePaymentTest,PaymentFlowTest,
                        WebhookTest,DisputeTest,PaymentPrivacyTest}.php
```
