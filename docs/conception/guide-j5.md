# Guide J5 — chat de mission et moteur de détection de contacts

Ce document explique le chemin exact d'un message de chat et le
fonctionnement du moteur de détection, fichier par fichier, avec le
« pourquoi » de chaque couche — même organisation que `guide-j3.md`
et `guide-j4.md`.

## Vue d'ensemble

```
POST /missions/{id}/messages  (throttle:messages 30/min)
  └─ StoreMessagePayload       : body requis, ≤ 2000 caractères (422)
       └─ MissionPolicy::sendMessage : participant de la mission (403)
            └─ SendMessage::handle
                 1. chat_policy acceptée        → sinon 428
                 2. mission à état chat ouvert  → sinon 409
                 3. ContactGuard::inspect       → 403 si restreint,
                    ContactDetector (NORMALISER → RÈGLES → SCORE
                    → DÉCISION) → texte masqué ou rejet 422
                 4. Message::create(body = texte MASQUÉ)
                 5. ContactGuard::flush → detections + alertes
                    + récidive/restriction
                 6. event(MessageSent) APRÈS commit
                      → canal privé mission.{id} (lecture seule côté front)
```

Règle d'or du J5 : **le texte original n'est jamais conservé** — ni
en base, ni dans les événements, ni dans les journaux. Seules les
règles déclenchées et le score sont journalisés dans `detections`.

---

## Action 1 — Envoyer un message

`POST /api/v1/missions/{id}/messages`

### Chemin de la requête

1. **`routes/api.php`** — `auth:sanctum` + `whereUuid('id')` +
   `throttle:messages` (30/min par utilisateur, limiteur Redis dans
   `AppServiceProvider`). Pas de `role:` : les deux participants
   (client ET intervenant) écrivent.
2. **`app/Http/Requests/Missions/StoreMessagePayload.php`** —
   `body` : requis, chaîne, ≤ 2000 caractères. La validation ne fait
   que borner la taille ; le contenu est du ressort de ContactGuard.
3. **`app/Http/Controllers/Missions/StoreMessageController.php`** —
   charge la mission (404), `authorize('sendMessage')`, délègue à
   `SendMessage`, répond **201** avec `MessageResource` et, si un
   texte a été masqué, un champ additionnel `warnings` (ex.
   `body : numéro masqué`).
4. **`app/Policies/MissionPolicy.php`** — `viewMessages()` et
   `sendMessage()` : `mission->isParticipant($user)` — le client et
   l'intervenant de CETTE mission uniquement (403 pour un tiers,
   testé).
5. **`app/Domains/Moderation/Application/SendMessage.php`** —
   l'orchestration, dans l'ordre des codes HTTP :
   - `chat_policy_accepted_at` NULL → **428** (l'utilisateur doit
     d'abord appeler `POST /me/chat-policy/accept`) ;
   - mission `confirmee` ou `annulee` → **409** « chat fermé »
     (lecture seule après clôture — voir « Décisions ») ;
   - `ContactGuard::inspect($sender, $body, 'message', contexte)` :
     le contexte = les `detection.context_messages` (5) derniers
     messages du même expéditeur dans la même mission sur
     `detection.context_window_minutes` (10 min) — pour le numéro
     découpé ;
   - décision `block` → la tentative est journalisée (`flush`)
     puis **422** ; décision `mask` → le texte masqué est stocké ;
   - `Message::create` avec `body` = version masquée, `was_masked`,
     puis `flush()` rattache `detection_id` à la première détection ;
   - **après enregistrement** : `event(new MessageSent(...))` —
     la diffusion ne peut pas annoncer un message annulé.
6. **`app/Domains/Moderation/Application/Events/MessageSent.php`** —
   `ShouldBroadcast` sur `PrivateChannel('mission.{id}')`, nom
   `message.sent`. Charge : `id`, `sender` (PublicUserResource :
   id/pseudo/rôle), `body` (masqué), `was_masked`, `created_at`.
   Le front Reçoit seulement — l'écriture reste par l'API
   (ADR-003).

### Lire l'historique

`GET /api/v1/missions/{id}/messages` → `IndexMessagesController` :
`viewMessages` (participants), `orderBy(created_at, id)` chronologique,
paginé 20/page, `MessageResource::collection` (enveloppe `data` +
`meta`/`links` standard Laravel).

### Accepter la politique chat

`POST /api/v1/me/chat-policy/accept` → `AcceptChatPolicyController` →
`AcceptChatPolicy` : pose `users.chat_policy_accepted_at = now()`
(idempotent). Réponse : `PublicUserResource` +
`chat_policy_accepted_at`. Tant que NULL, tout `POST messages` → 428.

---

## Action 2 — Le moteur de détection

### La chaîne obligatoire

`ContactDetector::inspect(string $text, array $context): DetectionResult`

1. **NORMALISER** — `Normalizer::normalize()` produit un
   `NormalizedText` : minuscules, NFKC (fullwidth → ASCII),
   suppression des caractères invisibles, retrait des accents
   (`transliterator`), table de confusions (`O/o→0`, `l/I→1`,
   `S→5`…) **uniquement dans les suites ressemblant à des chiffres**
   (pour ne pas détruire le texte), nombres en lettres FR/EN
   convertis en chiffres par `NumberWords`, séparateurs
   (espaces, points, tirets, barres) retirés dans les clusters.
2. **RÈGLES** — chaque `Rule` inspecte le texte normalisé et
   produit des `Hit` (règle + span) :
   - `PhoneNumberRule` : clusters de chiffres — 8 pour le local
     togolais, 9–15 avec indicatif (`+228`…) ; `trailingDigits()`
     expose les chiffres finaux pour le numéro découpé ;
   - `EmailRule` : formes directes et épelées (« arobase »,
     « (at) », « [dot] », « point ») ;
   - `UrlRule` : schémas, `www.`, domaines avec TLD, « point » ;
   - `SocialNetworkRule` : whatsapp/watsap, telegram, facebook,
     instagram, snapchat/snap, viber, signal, `@pseudo` ;
   - `ManagerContactRule` : demande du contact de
     l'admin/responsable/support/plateforme, FR et EN ;
   - `CircumventionRule` : « hors de l'appli/plateforme »,
     « payez-moi directement », espèces hors plateforme,
     contact différé.
3. **SCORE** — chaque règle pèse ; la somme est bornée à 100.
   `manager_contact` et `circumvention` pèsent lourd (≥ seuil
   `block`) ; téléphone/e-mail/réseau massent (`mask`).
4. **DÉCISION** — `pass` / `mask` / `block`. Masquage par défaut :
   les spans détectés sont remplacés par `[type masqué]`
   (`[numéro masqué]`, `[e-mail masqué]`, `[lien masqué]`,
   `[réseau masqué]`, `[contact masqué]`).
5. **JOURNALISER** — `ContactGuard` empile les détections
   (`pending`) puis `flush()` les persiste dans `detections` avec
   `user_id`, `source_type`, `source_id`, `score`, `decision`,
   `rules` — **jamais le texte**.

### ContactGuard — le point d'entrée unique

`app/Domains/Moderation/Application/ContactGuard.php` : tous les
textes libres passent par `inspect()` puis `flush()` :

- `ensureNotRestricted()` → **403** si `status = restreint` et
  `restricted_until` non expiré ;
- `inspect()` → `GuardedText` (texte à stocker, `wasMasked`,
  `blocked`, `labels`) ; les `pass` ne sont pas journalisés ;
- `flush()` → crée les `detections`, puis `createAlerts()`
  (une alerte `manager_contact`/`circumvention` par détection
  concernée, statut `ouverte`), puis `checkRecidive()` ;
- `checkRecidive()` → si `detections` de l'utilisateur ≥
  `detection.max_hits` (3) sur `detection.window_days` (7 j) :
  `status = restreint`, `restricted_until = +7 j`, et une alerte
  `recidive` (une par fenêtre).

### Où le moteur est branché (tous les textes libres)

| Cas d'usage | source_type | Champs inspectés |
|---|---|---|
| `PublishRequest` | `request` | `title`, `description`, toutes les valeurs texte de `details.*` et `items.*.label` |
| `SubmitOffer` | `offer` | `message` |
| `DeclareStep` | `step_note` | `note` |
| `SendMessage` | `message` | `body` (avec contexte chat) |
| `HandleAlert` | `alert_resolution` | `resolution` (bloquante → 422) |
| `SetUserRestriction` | `profile` | `motif` |

Chaque cas d'usage reçoit `$warnings` **par référence** et le
contrôleur l'ajoute à la réponse (`warnings: ["champ : règle masquée"]`)
quand un texte a été modifié — l'utilisateur voit le texte déjà
masqué, jamais l'original.

---

## Action 3 — Back-office des alertes

`GET /api/v1/backoffice/alerts` → `IndexAlertsController` :
`role:responsable,admin`, filtres `status` (ouverte/en_cours/traitee)
et `reason` (contact/manager_contact/circumvention/recidive),
paginé 20, `AlertResource` : `user` via PublicUserResource,
`detection` (score, decision, rules, source_type, date),
`resolution`, `handled_by/at` — **jamais de texte**.

`POST /api/v1/backoffice/alerts/{id}/handle` → `HandleAlertController`
→ `HandleAlert` : `status` ∈ {en_cours, traitee} + `resolution`
(≤ 1000, inspectée par ContactGuard — une résolution avec
coordonnées bloquantes → 422 sans traiter l'alerte). La résolution
masquée est stockée ; `handled_by/at` posés. `traitee` est terminal.

`POST /api/v1/backoffice/users/{id}/restriction` →
`SetUserRestrictionController` → `SetUserRestriction` : `action`
∈ {confirmer, lever}, `motif` obligatoire (inspecté), `until`
optionnel (défaut : maintenant + `detection.window_days`).
`confirmer` pose/renouvelle `status = restreint` +
`restricted_until` ; `lever` repasse `status = actif` et efface
`restricted_until`. **Traçé dans `audit_logs`** (acteur, sujet,
motif, dates) — même pattern que `ValidateProviderController`.

---

## Décisions de conception (à confirmer)

- **Restriction automatique** : au seuil `max_hits`, le compte
  passe `restreint` sans intervention humaine — un responsable
  doit ensuite lever ou confirmer (`audit_logs`). Le délai par
  défaut = `window_days` (7 j), prolongeable via `until`.
- **Fenêtre de contexte** : 5 messages / 10 minutes
  (`detection.context_*` dans `settings`, seedés) — borne le
  coût et le risque de faux positifs sur d'anciens messages.
- **Chat en lecture seule après clôture** : `confirmee`/`annulee`
  → 409 à l'envoi, GET toujours possible (preuve lisible).
  L'échange est figé une fois la mission soldée.
- **`block` = manifeste seulement** : téléphone/e-mail/réseau
  massent ; `manager_contact`/`circumvention` et scores très
  élevés bloquent en 422. Le masquage reste la réponse par défaut.
