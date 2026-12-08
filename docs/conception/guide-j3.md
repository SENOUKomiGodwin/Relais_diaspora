# Guide J3 — moteur de demandes, offres et attribution

Ce document explique, pour chacune des trois actions principales, le
chemin exact d'une requête dans le code : fichier par fichier, avec le
« pourquoi » de chaque couche. Il sert à relire et à expliquer le code
en soutenance.

## Vue d'ensemble des couches

```
HTTP request
  └─ routes/api.php            : URL → contrôleur invocable + middleware
       └─ middleware sanctum   : authentification (jeton Bearer)
       └─ middleware role:…     : premier filtre de rôle (grossier)
       └─ middleware throttle   : limitation de débit (Redis)
            └─ FormRequest      : validation des entrées (422)
                 └─ Policy      : droits par objet (403)
                      └─ Cas d'usage (App\Domains\Requests\Application)
                           : TOUTE la règle métier, dans une transaction
                            └─ Modèles Eloquent + enums
                                 └─ JsonResource : LA SEULE forme de sortie
```

Pourquoi cette organisation (ADR-001) : le contrôleur ne contient
**aucune** règle métier — il ne fait que traduire HTTP ↔ cas d'usage.
Toute la logique est testable sans HTTP et localisée dans
`app/Domains/Requests/`.

---

## Action 1 — Publier une demande (`POST /api/v1/requests`)

### Chemin de la requête

1. **`routes/api.php`** — la route est dans le groupe `auth:sanctum` +
   `role:client` + `throttle:requests` (10 publications/min par
   utilisateur). Un intervenant est refusé ici, avant même le
   contrôleur : c'est le filtre de rôle « grossier ».
2. **`app/Http/Requests/Requests/StoreRequestPayload.php`** — le
   FormRequest. Il choisit la classe de règles selon `type`
   (`PayloadRules::for($type)`) puis ajoute les règles communes
   (`title`, `location_public`, `deadline_at`, `budget_max_xof`…).
   `authorize()` renvoie `true` : le droit fin est vérifié par la
   policy, pas ici — la validation et l'autorisation sont deux
   questions séparées.
3. **`app/Http/Requests/Requests/Payloads/*`** — une classe de règles
   par type (`CourseRules`, `ServiceRules`, `MaisonRules`,
   `ConstructionRules`). Chacune déclare les clés autorisées de
   `details` et la closure `rejectUnknownKeys()` qui transforme toute
   clé inconnue en erreur 422 — jamais ignorée en silence, comme
   convenu avec le front.
4. **`app/Http/Controllers/Requests/StoreRequestController.php`** —
   contrôleur invocable, 15 lignes : `authorize('create', …)` puis
   délègue à `PublishRequest` et sérialise via `RequestResource`.
5. **`app/Policies/ServiceRequestPolicy.php`** — `create()` vérifie
   `role === client` (redondant avec le middleware, volontaire : la
   policy protège aussi les appels futurs hors route).
6. **`app/Domains/Requests/Application/PublishRequest.php`** — le cas
   d'usage. Une `DB::transaction` crée la demande (`status` fixé
   explicitement à `publiee` — le défaut SQL ne serait pas relu en
   mémoire) puis les lignes `request_items` pour les courses.
   `client_id` vient de `$request->user()`, jamais du payload : un
   client ne peut pas publier pour un autre.
7. **`app/Http/Resources/RequestResource.php`** — formate la réponse.
   Règle clé : `address_private` n'est incluse que si
   `canSeeAddress()` l'autorise (client auteur, ou provider de la
   mission après attribution). La clé est **omise**, pas mise à `null`,
   pour les autres — le front n'a pas à deviner.

### Points à retenir en soutenance

- **422 vs 403** : une charge invalide est refusée par le FormRequest
  (422) avant toute logique ; un droit manquant par la policy/middleware
  (403). Les deux sont distincts et testés.
- **Les champs forgés** (`status`, `client_id`, `id`) ne sont pas dans
  `validated()` : Laravel les ignore, et le test
  `ignore status et client_id forgés` le prouve.
- **Montants en entiers** (`bigint`, jamais de flottant) — règle du
  dictionnaire de données.

---

## Action 2 — Déposer une offre (`POST /api/v1/requests/{id}/offers`)

### Chemin de la requête

1. **`routes/api.php`** — `role:intervenant` + `throttle:offers`
   (20 offres/min par utilisateur).
2. **`app/Http/Requests/Requests/StoreOfferPayload.php`** — valide
   `price_xof` (> 0), `delay_hours` (> 0), `message` (≤ 1000).
3. **`app/Http/Controllers/Requests/StoreOfferController.php`** —
   charge la demande (`where('id', $id)->firstOrFail()` → 404 si
   inconnu ou non-UUID, la route impose déjà `whereUuid`), puis
   `authorize('create', [Offer::class, $model])`.
4. **`app/Policies/OfferPolicy.php`** — `create()` exige
   `isValidatedProvider()` (rôle intervenant **et**
   `validation_status = valide`). Le statut de la demande n'est PAS
   vérifié ici : une offre sur une demande non `publiee` doit
   répondre **409** (règle métier), pas 403 (problème de droits) —
   c'est une décision assumée.
5. **`app/Domains/Requests/Application/SubmitOffer.php`** — les
   conditions métier, dans l'ordre :
   - demande `publiee` sinon **409** ;
   - `price_xof ≤ budget_max_xof` **uniquement pour les demandes de
     type `course`** (ajustement J4 confirmé avec le binôme : pour
     `service`, `maison` et `construction`, le budget est indicatif
     et une offre peut le dépasser), sinon `ValidationException` →
     **422** ;
   - une seule offre par intervenant → pré-vérification **409**, et la
     contrainte `UNIQUE(request_id, provider_id)` rattrape la course
     en 409 aussi (code `23505` intercepté).
6. **`OfferResource`** — réponse 201 avec `provider` via
   `PublicUserResource` (id, pseudo, rôle — jamais de contact).

---

## Action 3 — Accepter une offre (`POST …/offers/{offerId}/accept`)

C'est le cœur du J3 : une seule transaction, un verrou, aucun état
intermédiaire possible.

### Chemin de la requête

1. **`routes/api.php`** — `role:client` + double `whereUuid`.
2. **`app/Http/Controllers/Requests/AcceptOfferController.php`** —
   charge la demande, puis l'offre **filtrée par `request_id`** : une
   offre d'une autre demande est introuvable ici → **404** (on ne
   révèle pas son existence dans un autre contexte — choix 404 plutôt
   que 409, à confirmer). Ensuite `authorize('accept', $offer)`.
3. **`app/Policies/OfferPolicy.php`** — `accept()` : le client doit
   être l'auteur de la demande (`$offer->request->client_id`). Un
   autre client → 403 ; un intervenant → déjà bloqué par le middleware.
4. **`app/Domains/Requests/Application/AcceptOffer.php`** — UNE
   `DB::transaction` :
   - `lockForUpdate()` sur la ligne `requests` : toute acceptation
     concurrente attend la fin de celle-ci, relit le statut et échoue
     en 409 — **une seule mission** même sous charge ;
   - vérifications : demande `publiee`, offre `en_attente` et bien
     rattachée (sinon 409) ;
   - offre choisie → `acceptee`, toutes les autres `en_attente` de la
     demande → `refusee` ;
   - demande → `attribuee` ;
   - `Mission::create` (statut `attribuee`) **+ première
     `mission_steps`** (acteur = client) — l'invariant « une mission a
     au moins une étape » est garanti par la transaction : soit tout
     réussit, soit rien ;
   - la contrainte `UNIQUE(requests.id)` sur `missions.request_id` est
     le dernier rempart.
5. **`MissionResource`** — réponse 201 : mission avec `client`,
   `provider`, `request` (via `RequestResource`, donc `address_private`
   visible pour le provider retenu), `offer` et `steps`.

---

## Lecture — qui voit quoi (règle la plus subtile)

`ServiceRequest::isVisibleTo($user)` (instance) et
`scopeVisibleTo` (requête) partagent la même règle :

| Lecteur | Demandes visibles |
|---|---|
| Client | uniquement les siennes (`client_id`) |
| Intervenant **validé** | `publiee` + celles où il a une offre (même refusée) |
| Intervenant non validé | rien — 403 dès la liste (`RequestQueries`) |
| Back-office | toutes |

`address_private` est une seconde couche, dans `RequestResource` :
visible pour le client auteur et pour `mission.provider_id` seulement.
Le `mission` est eager-loadé (`with('mission')`) pour éviter un N+1.

Les offres (`GET /requests/{id}/offers`) : client auteur et back-office
voient tout ; un intervenant validé **qui a déposé une offre** sur la
demande ne voit que la sienne — la liste révèle les prix des
concurrents. Un intervenant sans offre reçoit **200 avec une liste
vide** (ajustement J4 : l'absence d'offre n'est pas un problème de
droits).

---

## Garanties de non-régression

- `tests/Feature/Requests/` et `tests/Feature/Offers/` : 70+ tests Pest
  couvrant les 4 types, les 403/404/409/422/429, la visibilité,
  `address_private` et le test de confidentialité J3
  (`J3PrivacyTest` parcourt toutes les routes × tous les rôles).
- `DemoRequestsSeeder` (idempotent, via `AUTO_SEED_DEMO`) : 4 demandes
  publiées + offres, 1 demande attribuée avec mission — pour le front.
