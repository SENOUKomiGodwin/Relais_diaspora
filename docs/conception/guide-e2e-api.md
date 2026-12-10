# Guide E2E API — comptes de démonstration et scénarios

Pour le binôme front-end et les tests de bout en bout **côté API**.
Base : `http://localhost:8080/api/v1` (via le WAF). Aucun test
Playwright ici : ils appartiennent au front.

> OTP : jamais renvoyés par l'API. En `APP_ENV=local` ils sont dans
> `docker compose logs api` (`OTP de connexion pour l'utilisateur …`
> et `OTP paiement release|receipt pour le paiement …`).
> Raccourci recette : `scripts/smoke-test.sh` fait tout le parcours
> §1 automatiquement.

## 1. Comptes de démonstration

Mot de passe commun : `RelaisDemo!2026` (seed `DemoUsersSeeder`,
`AUTO_SEED_DEMO=true`).

| Compte | Rôle | Statut | Usage |
|---|---|---|---|
| `client@demo.relais` | client | actif | publie des demandes, paie |
| `livreur@demo.relais` | intervenant | **validé** | offres, missions, appels, confirme les paiements |
| `prestataire@demo.relais` | intervenant | en attente | voir le refus 403 côté offres |
| `responsable@demo.relais` | responsable | actif | back-office (validation, litiges, alertes) |
| `admin@demo.relais` | admin | actif | idem responsable |

> Le moteur de modération **restreint un compte après 3 détections**
> de coordonnées sur 7 jours : pour les scénarios qui envoient des
> numéros/e-mails exprès (§3), créez un compte frais via
> `POST /auth/register` (role `client`, `consent: true`) plutôt que
> le compte démo partagé.

## 2. Scénario course complète (succès)

Tous les corps JSON sont dans `openapi.yaml` ; étapes :

1. `POST /auth/login` `{email,password}` → `otp_sent` ; renvoyer avec
   `otp` → `token`.
2. `POST /me/chat-policy/accept` (Bearer) — **obligatoire avant le
   premier message** sinon 428.
3. `POST /requests` (client) — type `course` :
   `{type:"course", title, description, location_public,
   budget_max_xof, details:{pickup_place, delivery_place},
   items:[{label, quantity}]}` → 201, `id`.
4. `POST /requests/{id}/offers` (intervenant) `{price_xof,
   delay_hours, message?}` → 201, `id` de l'offre.
5. `POST /requests/{id}/offers/{offerId}/accept` (client) → 201,
   mission `attribuee` (champ `id` de la mission).
6. `POST /missions/{id}/steps` (intervenant) : `en_cours` →
   `preuve_deposee` (**multipart**, `proofs[]` image requise) →
   `en_route`.
7. `POST /missions/{id}/delivery-code` (client) → 200 +
   `delivery_code` en clair **une seule fois**.
8. `POST /missions/{id}/delivery-code/validate` (intervenant)
   `{code}` → mission `livree`.
9. `POST /missions/{id}/call-token` (l'un des deux) →
   `{token,url,room,expires_in}` (audio seul, 5 min).
10. `POST /payments` (client) `{mission_id}` + en-tête
    `Idempotency-Key` → 201 ; le webhook PSP amène `sequestre`
    (~immédiat avec le simulateur).
11. `POST /payments/{id}/otp` puis `/confirm {otp}` (client) →
    `versement_envoye` → `attente_confirmation`.
12. `POST /payments/{id}/otp` puis `/confirm {otp}` (intervenant)
    → `cloture` ; la mission passe `confirmee`.
13. `GET /payments/{id}/receipt` → reçu JSON (clôturé seulement).

Erreurs utiles : 409 transition impossible, 422 validation,
403 hors rôle/objet, 428 politique chat non acceptée, 429 débit.

## 3. Scénario message bloqué / masqué

`POST /missions/{id}/messages` `{body}` (après acceptation de la
politique chat, mission `attribuee` ou plus) :

- `body` avec numéro de téléphone ou e-mail → **201** avec
  `was_masked: true`, texte caviardé, détection journalisée
  (`detections`) ; au 3ᵉ détection sur 7 j → compte `restreint`
  (403 sur les publications de texte libre pendant
  `restricted_until`).
- `body` tentant de contourner (demander le contact du
  responsable, etc.) → possible **422** `body` « coordonnées
  interdites » selon le score du détecteur.
- Les `warnings` de la réponse listent les motifs masqués.

## 4. Scénarios paiement (simulateur)

`PSP_SCENARIO` dans `.env` au démarrage du simulateur, ou champ
`scenario` dans le corps de `POST /payments` :

| Scénario | Effet |
|---|---|
| `success` | `funds_received` → `sequestre`, puis `payout_sent` après OTP client |
| `failed` | webhook `failed` → `echoue` |
| `delayed` | webhook après `PSP_DELAY_SECONDS` |
| `replay` | même `event_id` deux fois → second = `duplicate:true` |

Litige : `POST /payments/{id}/dispute` `{reason}` (client depuis
`sequestre`, client/intervenant depuis `attente_confirmation`) ;
décision responsable : `POST /backoffice/disputes/{id}/decide`
`{decision:"release"|"refund", comment}` — comment **obligatoire**.

## 5. Webhooks (hors navigateur)

- `POST /webhooks/psp` : public, `X-Signature` =
  HMAC-SHA256(`X-Timestamp` + `.` + corps brut, `PSP_WEBHOOK_SECRET`),
  `X-Timestamp` à ±5 min. Rejeu `event_id` → 200 sans effet.
- `POST /webhooks/livekit` : `Authorization: Bearer <JWT>` signé
  avec `LIVEKIT_API_SECRET`, claims `iss`/`exp`/`sha256` (empreinte
  hex du corps brut). `room_finished` renseigne
  `call_sessions.ended_at`.

## 6. Limites utiles pour les tests E2E

- Ne jamais chaîner plus de 10 `POST /requests`/min, 30 messages/min,
  10 paiements/min par utilisateur (429 sinon — prévu).
- Les codes de remise et OTP paiement expirent (`otp.ttl_minutes`,
  `delivery_code` TTL dans `settings`).
- Les IDs sont des UUID v7 ; les dates en ISO 8601.
- `GET /api/v1/health` = sonde (200) sans authentification.
