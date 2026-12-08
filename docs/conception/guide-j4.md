# Guide J4 — suivi de mission, preuves, code de remise et temps réel

Ce document explique le chemin exact d'une requête pour les trois
grandes actions du J4 : déclarer une étape avec preuve, générer puis
valider le code de remise, et s'abonner au temps réel. Fichier par
fichier, avec le « pourquoi » de chaque couche — même organisation
que `guide-j3.md`.

## Vue d'ensemble

```
HTTP request (multipart ou JSON)
  └─ routes/api.php              : URL → contrôleur + auth:sanctum
       └─ throttle                : steps 10/min, delivery-code 10/min
       └─ FormRequest             : validation des entrées (422)
            └─ Policy              : droits par objet (403)
                 └─ Cas d'usage    : TOUTE la règle métier, transaction
                      └─ MissionStateMachine : SEUL endroit qui change
                         le statut d'une mission (409 si transition
                         non prévue)
                           └─ StoreProofFile : GD ré-encode, disque privé
                                └─ event(MissionStatusChanged)
                                     APRÈS commit → file Redis → Reverb
                                        └─ canal privé mission.{id}
```

Règle d'or du J4 : **le statut d'une mission ne change jamais ailleurs
que dans `MissionStateMachine`**, appelée depuis un cas d'usage, dans
la même transaction que la ligne `mission_steps` correspondante.

---

## Action 1 — Déclarer une étape avec preuve

`POST /api/v1/missions/{id}/steps` (multipart/form-data)

### Chemin de la requête

1. **`routes/api.php`** — `auth:sanctum` + `whereUuid('id')` +
   `throttle:mission-steps` (10/min par utilisateur). Pas de
   `role:` ici : le droit dépend de l'objet (intervenant de CETTE
   mission), pas du rôle seul — c'est la policy qui tranche.
2. **`app/Http/Requests/Missions/StoreStepPayload.php`** — valide
   `status` (dans l'énumération `MissionStatus` — être dans
   l'énumération ne suffit pas, la transition reste décidée par la
   machine à états → 409 possible), `note` (≤ 1000), `proofs` (tableau
   0–5, chaque fichier `image/jpeg|png|webp`, ≤ 5 Mo). Le `mimetypes`
   de Laravel vérifie le contenu réel (fileinfo), pas l'extension.
3. **`app/Http/Controllers/Missions/StoreStepController.php`** —
   charge la mission (404 si inconnu/non-UUID), `authorize('declareStep')`,
   délègue à `DeclareStep`, répond **201** avec `MissionStepResource`.
4. **`app/Policies/MissionPolicy.php`** — `declareStep()` : l'utilisateur
   doit être le `provider_id` de la mission **et** un intervenant
   validé. Le client → 403, un tiers → 403.
5. **`app/Domains/Requests/Application/DeclareStep.php`** — UNE
   `DB::transaction` avec `lockForUpdate()` sur la mission :
   - `MissionStateMachine::allowsStep($actuel, $cible)` → sinon **409**
     (sauts d'étapes, retours en arrière, états finaux — tous refusés,
     testé) ;
   - `requiresProof()` (`en_cours → preuve_deposee`) sans fichier →
     `ValidationException` → **422** ;
   - chaque upload passe par `StoreProofFile` (ci-dessous) — les lignes
     `files` sont créées dans la même transaction : une étape sans sa
     preuve ne peut pas exister ;
   - `mission_steps` créée (`actor_id` = intervenant, `note`,
     `proof_file_id` = première preuve pour la colonne historique du
     dictionnaire) ;
   - `mission_step_files` (pivot N-N, 0–5 preuves par étape — le
     dictionnaire n'avait qu'une colonne unique `proof_file_id`, d'où
     la migration `2026_12_10_000001`) ;
   - statut de la mission mis à jour — **uniquement** via la machine
     à états ;
   - **après le commit** : `event(new MissionStatusChanged(...))`.
     La file Redis ne peut pas annoncer un statut qui serait annulé
     par un rollback.
6. **`app/Domains/Requests/Application/StoreProofFile.php`** —
   l'ingestion d'un fichier :
   - `mime_content_type()` revérifie le type réel → 422 si pas
     JPEG/PNG/WebP (une extension `.png` sur du texte est refusée) ;
   - **ré-encodage GD** (`imagecreatefromstring` → `imagejpeg`/
     `imagepng`/`imagewebp`) : c'est ce qui supprime les métadonnées
     EXIF/GPS — un fichier avec GPS intégré ressort sans coordonnées.
     D'où l'extension `gd` du Dockerfile (seule dépendance système
     ajoutée en J4, requise par la spec) ;
   - nom stocké = UUID, jamais le nom d'origine ; disque `local`
     privé (volume `app_storage`, aucun lien public) ;
   - ligne `files` : `sha256`, `mime_type`, `size_bytes`, `kind`
     (`receipt` pour une course, `proof` sinon).

### Télécharger une preuve

`GET /api/v1/files/{id}` — `ShowFileController` : 404 si inconnu,
`MissionFilePolicy::view()` (participants de la mission, ou auteur
hors mission) → 403 pour un tiers, puis stream avec `Content-Type`
contrôlé + `X-Content-Type-Options: nosniff`. Jamais d'URL publique.

---

## Action 2 — Code de remise

### Pourquoi le client génère et l'intervenant saisit

Le code prouve que **le destinataire a bien reçu** la livraison : le
client (ou la personne qui reçoit) génère le code et le communique à
l'intervenant au moment de la remise. Si c'était l'inverse, le
fournisseur pourrait « se livrer à lui-même ». Décision à confirmer
avec le binôme.

### Génération — `POST /missions/{id}/delivery-code` (client)

1. **`GenerateDeliveryCodeController`** → `authorize('generateDeliveryCode')`
   (client de la mission) → **`GenerateDeliveryCode`** :
   - mission `en_route` sinon **409** ;
   - code = `random_int` 6 chiffres ;
   - stocké **haché** (`delivery_code_hash`, comme un mot de passe —
     la base ne contient jamais le code) + `delivery_code_expires_at`
     (`settings.delivery_code.ttl_hours`, 24 h) +
     `delivery_code_attempts` remis à 0 ;
   - un nouveau code **invalide l'ancien** (hash écrasé) ;
   - réponse : `MissionResource` + `delivery_code` **en clair, une
     seule fois** — champ `additional`, jamais stocké, journalisé ni
     rediffusé.

### Validation — `POST /missions/{id}/delivery-code/validate` (intervenant)

1. **`ValidateDeliveryCodePayload`** — `code` : 6 chiffres.
2. **`ValidateDeliveryCodeController`** → `authorize('validateDeliveryCode')`
   (provider de la mission).
3. **`ValidateDeliveryCode`** — le point le plus délicat du J4 :
   l'incrément du compteur de tentatives doit **survivre** à l'échec.
   Si on incrémentait dans la transaction qui échoue ensuite, le
   rollback annulerait le compteur et le brute-force serait possible
   (T26). Le code fait donc :
   - lit la mission sous `lockForUpdate` ;
   - hash absent ou expiré ou déjà > `max_attempts` → **422/429** ;
   - code faux → UPDATE `delivery_code_attempts + 1` **hors
     transaction**, puis `ValidationException` → **422** (ou **429**
     et invalidation du code au-delà de `max_attempts`, 5 par défaut
     dans `settings`) ;
   - code bon → transaction : mission `en_route → livree` via la
     machine à états, `delivered_at` posé, **hash effacé** (usage
     unique), étape `livree` créée, événement diffusé après commit.
   - un code déjà utilisé ne marche plus (hash à `null`).
   - limitation de débit Redis en plus (`throttle:delivery-code`).

`DeliveryCodeConfig` lit les paramètres dans `settings` :
`delivery_code.ttl_hours` (24) et `delivery_code.max_attempts` (5) —
configurables sans redéploiement.

---

## Action 3 — Temps réel (Reverb)

### Côté API

- **`app/Domains/Requests/Application/Events/MissionStatusChanged.php`**
  — `ShouldBroadcast` (file Redis + worker, jamais dans la requête),
  canal `PrivateChannel('mission.{id}')`, nom d'événement
  `mission.status_changed`, charge = `{status, step}` où `step` est un
  `MissionStepResource` (donc IDs de fichiers, jamais de chemin).
  Appelé par `DeclareStep`, `ValidateDeliveryCode`, `CancelMission`
  **après le commit**.
- **`routes/channels.php`** — `Broadcast::channel('mission.{id}')` :
  vrai uniquement si `user.id` = `client_id` ou `provider_id` de la
  mission. Tout autre authentifié → refusé.
- **`bootstrap/app.php`** — `withBroadcasting(channels:, attributes:
  ['prefix' => 'api/v1', 'middleware' => ['auth:sanctum']])` :
  l'endpoint d'authentification est `POST /api/v1/broadcasting/auth`
  avec le jeton Bearer Sanctum. (`withRouting(channels:)` aurait
  aussi monté `/broadcasting/auth` en middleware `web`/CSRF — inutile
  pour une API.)
- **`docker/nginx/default.conf`** — `location /app/` proxifie en
  WebSocket vers `reverb:8080` (Upgrade/Connection) ; le WAF laisse
  passer (DetectionOnly, à surveiller).

### Côté front-end (procédure d'abonnement)

1. Récupérer le jeton Sanctum (login OTP habituel).
2. `POST /api/v1/broadcasting/auth` avec `socket_id` et `channel_name=private-mission.{id}`
   → réponse `{auth: "..."}` (signature).
3. Ouvrir le WebSocket : `ws://<hôte>/app/<REVERB_APP_KEY>` (via le
   WAF/Nginx, même origine que l'API).
4. Écouter l'événement `mission.status_changed` sur
   `private-mission.{id}` : charge `{status, step}` — `step.status`
   est le pas franchi, `step.proofs[].id` les fichiers à télécharger
   via `GET /files/{id}`.
5. À réception : invalider la query `missions`/`mission` (TanStack
   Query) ou fusionner `status` localement.

> Non vérifié en conditions réelles : la connexion WebSocket de bout
en bout n'a pas été testée avec un client réel dans Docker — les
autorisations de canal et la diffusion sont couvertes par Pest
(`Event::fake` + endpoint d'auth), pas par un client WS. À valider
avec le front.

---

## Machine à états — `MissionStateMachine`

`app/Domains/Requests/Domain/MissionStateMachine.php` — table de
transitions + `allowsStep()` / `requiresProof()` /
`allowsDeliveryValidation()` / `allowsCancellation()`. `livree →
confirmee` existe dans la table (paiement J6) mais **aucune route ne
l'expose**. Toute transition non listée → 409.

## Ajustements J3 appliqués (confirmés avec le binôme)

- Plafond budgétaire : le refus 422 d'une offre `> budget_max_xof`
  ne s'applique **qu'aux demandes `course`** (`SubmitOffer`).
- `GET /requests/{id}/offers` : un intervenant sans offre reçoit
  **200 avec une liste vide**.

## Tests

`tests/Feature/Missions/` + `tests/Unit/MissionStateMachineTest` :
transitions autorisées/interdites, rôles, preuves obligatoires,
fichiers (type, taille, EXIF, UUID, droits), code de remise
(hash, expiration, tentatives, usage unique), annulation, broadcast,
liste, parcours complet « course complète », confidentialité J4.
