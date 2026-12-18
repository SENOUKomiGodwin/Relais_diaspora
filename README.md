# Relais Diaspora

Application web progressive (PWA) et API pour commander, suivre et payer à distance des courses et des services au pays, sans jamais échanger ses contacts.

Projet de fin de séquence · Simplon.co · durée : 8 jours · binôme.

> **Données et argent simulés.** Aucun argent réel, aucun SMS réel, aucune donnée personnelle réelle.

## Binôme

| Rôle J1 à J4 | Rôle J5 à J8 | Nom |
|---|---|---|
| Back-end | Front-end | _Apprenant A : SENOU Komi Godwin |
| Front-end | Back-end | _Apprenant B : SABA Akouété Félicio |

D

## Lancement

### Lancement en une commande

```bash
./scripts/init-env.sh        # Linux/macOS (copie .env.example → .env, génère APP_KEY)
# ou : scripts\init-env.ps1  # Windows PowerShell
docker compose up -d --build
./scripts/smoke-test.sh      # recette complète : 29 étapes, code de sortie ≠ 0 si KO
```

`AUTO_MIGRATE=true` et `AUTO_SEED_DEMO=true` (dans `.env.example`) font
tourner migrations et seed idempotents au premier démarrage du conteneur
`api` — c'est ce qui permet le démarrage « zéro » depuis un clone. En
production : `AUTO_SEED_DEMO=false` (voir
[`docs/exploitation/deploiement.md`](docs/exploitation/deploiement.md)).

### Mode déploiement (par défaut — `docker compose up` suffit)

Le code et les dépendances sont **dans l'image** (`backend/Dockerfile`,
cible `runtime`, `composer install --no-dev`). Aucun montage de code,
aucun volume de dépendances : ce qui tourne est exactement ce que la CI
et Trivy ont scanné.

```bash
# 1. Copier .env.example vers .env et remplir les secrets
#    (mot de passe PostgreSQL/Redis, clés Reverb, LiveKit, PSP)

# 2. Générer APP_KEY puis démarrer la pile (WAF + Nginx + API + workers)
docker compose up -d --build
```

Dans `.env`, `AUTO_MIGRATE=true` fait exécuter `php artisan migrate
--force` au démarrage du conteneur `api`, et `AUTO_SEED_DEMO=true` lance
aussi `php artisan db:seed --force` (settings + comptes de démonstration ;
les seeders sont idempotents, un redémarrage ne duplique rien).

> **Note exploitation** : nginx et le WAF résolvent leurs upstreams au
> démarrage. Après avoir recréé un conteneur PHP (`api`, `reverb`,
> `worker`, `scheduler`), faire `docker compose restart nginx waf`.

### Mode développement

Montage du code `./backend`, dépendances de dev (Pest, Larastan, Pint)
via la cible `dev` du Dockerfile, et volumes nommés pour contourner les
droits Windows :

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
```

Le code exécuté n'est alors **pas** celui de l'image — utiliser ce mode
uniquement pour développer et tester. Après un changement de
`composer.json`/`composer.lock` ou un `down -v`, recréer les volumes
(`docker compose … down -v` puis `up`) pour réinitialiser `vendor`.

### API et comptes de démonstration

L'API est joignable via le WAF sur `http://localhost:8080/api/v1/...`
(sonde : `GET /api/v1/health`).

Mot de passe commun : `RelaisDemo!2026` (données fictives). La connexion
se fait en deux temps : `POST /api/v1/auth/login` avec e-mail + mot de
passe renvoie `otp_sent`, puis le même appel avec `otp` (code à 6
chiffres journalisé dans les logs du conteneur `api` en environnement
`local` : `docker compose logs api | grep OTP`). Identifiants erronés
→ 401 ; code OTP invalide ou expiré → 422 (`errors.otp`).

| Rôle | E-mail |
|---|---|
| Client | `client@demo.relais` |
| Intervenant validé | `livreur@demo.relais` |
| Intervenant en attente | `prestataire@demo.relais` |
| Responsable back-office | `responsable@demo.relais` |
| Administrateur | `admin@demo.relais` |

### Tests et qualité (back-end)

Pest, Pint et Larastan ne sont installés que dans l'image `dev` : les
tests se lancent donc en mode développement.

```bash
# 1. Démarrer la pile en mode dev (montage du code + dev-deps)
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build

# 2. Préparer la base de test une fois (base PostgreSQL dédiée)
docker compose exec postgres psql -U relais -d relais -c "CREATE DATABASE relais_test;"

# 3. Tests et qualité dans le conteneur api
docker compose exec api vendor/bin/pest              # Pest, 297 tests
docker compose exec api vendor/bin/pint --test        # style Laravel
docker compose exec api vendor/bin/phpstan analyse --memory-limit=1G  # Larastan niveau 5
```

> `php artisan test` n'existe pas dans ce projet : Pest s'appelle via
> `vendor/bin/pest` directement.

### Développer le front

Deux façons de faire tourner la PWA :

- **Contre l'API Docker (recommandé)** : `docker compose up -d` puis
  `cd frontend && npm run dev` → http://localhost:5173. Le proxy Vite
  `/api` et `/app` (WebSocket) pointe vers `http://localhost:8080`,
  donc pas de CORS. Le code OTP se lit avec `scripts/otp.sh`
  (Git Bash) ou `scripts/otp.ps1` (PowerShell) — il n'est journalisé
  qu'en `APP_ENV=local`, jamais en production.
- **Image Docker** : après toute modification de `frontend/`,
  reconstruire avec `scripts/rebuild-front.sh` (Git Bash) ou
  `scripts/rebuild-front.ps1` (PowerShell) — équivalent à
  `docker compose up -d --build nginx && docker compose restart waf`
  (le WAF résout l'upstream nginx une seule fois au démarrage).

Qualité front : `cd frontend && npm ci && npm run lint &&
npm run typecheck && npm test && npm run build`. Les types API sont
régénérés depuis `docs/api/openapi.yaml` avec `npm run api:types`.

**Service worker** : en dev, aucun SW n'est enregistré (les modules
Vite et le proxy API ne doivent pas être interceptés) et un SW
résiduel est désinscrit au démarrage. Si une ancienne version de la
PWA reste affichée en prod : Edge → `edge://serviceworker-internals`
ou Paramètres → Application → Stockage → « Effacer les données du
site ». Le script `scripts/smoke-auth.sh` rejoue le parcours
d'inscription/connexion OTP contre `http://localhost:8080`.

### Recette et contrats

```bash
./scripts/smoke-test.sh      # parcours complet via :8080 (inscription, OTP,
                             # demande→offre→mission→étapes→code de remise,
                             # chat masqué, paiement jusqu'à clôture, appel)
./scripts/check-openapi.sh   # compare route:list ↔ openapi.yaml (doit être 0 écart)
./scripts/waf-check.sh       # 10 charges malveillantes → 403 + parcours légitime
```

La CI (GitHub Actions) exécute Pest + Pint + PHPStan + `composer audit`,
gitleaks sur tout l'historique, construction de l'image et analyse
Trivy (CRITICAL corrigeables) sur chaque pull request. Le pipeline de
déploiement manuel/étiquette est dans
[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) — voir
[`docs/exploitation/deploiement.md`](docs/exploitation/deploiement.md)
pour les secrets requis et la procédure de retour arrière (testée).

## API — J3 : demandes, offres, missions

Toutes les routes sont sous `/api/v1` et derrière `auth:sanctum`.
Contrat détaillé : [`docs/api/openapi.yaml`](docs/api/openapi.yaml) ;
parcours du code : [`docs/conception/guide-j3.md`](docs/conception/guide-j3.md)
(J3), [`docs/conception/guide-j4.md`](docs/conception/guide-j4.md) (J4)
et [`docs/conception/guide-j5.md`](docs/conception/guide-j5.md) (J5),
[`docs/conception/guide-j6.md`](docs/conception/guide-j6.md) (J6).

| Méthode | Route | Rôle |
|---|---|---|
| POST | `/requests` | Publier une demande (client, 4 types) — limite 10/min |
| GET | `/requests` | Liste paginée, filtres `type`/`status` |
| GET | `/requests/{id}` | Détail (visibilité par rôle et par objet) |
| POST | `/requests/{id}/cancel` | Annuler (client auteur, si `publiee`) |
| POST | `/requests/{id}/offers` | Déposer une offre (intervenant validé) — limite 20/min |
| GET | `/requests/{id}/offers` | Offres (client : toutes ; intervenant : les siennes, liste vide sinon) |
| POST | `/requests/{id}/offers/{offerId}/accept` | Attribuer → mission + 1ʳᵉ étape (transaction) |
| GET | `/missions` | Mes missions (client ou intervenant), filtre `status` — J4 |
| GET | `/missions/{id}` | Mission, étapes avec preuves et paiement actif (2 participants uniquement) |
| POST | `/missions/{id}/steps` | Déclarer une étape + preuves (intervenant, multipart) — limite 10/min — J4 |
| POST | `/missions/{id}/delivery-code` | Générer le code de remise (client, `en_route`) — J4 |
| POST | `/missions/{id}/delivery-code/validate` | Valider la remise par code (intervenant) — J4 |
| POST | `/missions/{id}/cancel` | Annuler une mission `attribuee` (client) — J4 |
| GET | `/files/{id}` | Télécharger une preuve (2 participants uniquement) — J4 |
| GET | `/missions/{id}/messages` | Historique du chat, paginé chronologique (2 participants) — J5 |
| POST | `/missions/{id}/messages` | Envoyer un message (30/min, texte masqué par le moteur) — J5 |
| GET | `/me` | Profil de l'utilisateur courant (statut, validation, politique chat) |
| POST | `/me/chat-policy/accept` | Accepter la politique chat (avant le 1er message) — J5 |
| GET | `/backoffice/providers` | Intervenants à valider, filtre `validation_status` (défaut `en_attente`) — responsable/admin |
| POST | `/backoffice/providers/{id}/validate` | Valider ou refuser un intervenant (responsable/admin) |
| GET | `/backoffice/alerts` | Alertes du moteur de détection (responsable/admin) — J5 |
| POST | `/backoffice/alerts/{id}/handle` | Traiter une alerte (en_cours / traitee) — J5 |
| POST | `/backoffice/users/{id}/restriction` | Confirmer ou lever une restriction (auditée) — J5 |
| POST | `/payments` | Lancer le paiement d'une mission (`Idempotency-Key`, client) — J6 |
| GET | `/payments/{id}` | Détail du paiement (participants + responsables) — J6 |
| POST | `/payments/{id}/otp` | Demander un OTP de confirmation (client / intervenant) — J6 |
| POST | `/payments/{id}/confirm` | Confirmer la remise / la réception avec OTP — J6 |
| POST | `/payments/{id}/dispute` | Ouvrir un litige (motif filtré) — J6 |
| GET | `/payments/{id}/receipt` | Reçu JSON (paiement `cloture` uniquement) — J6 |
| POST | `/webhooks/psp` | Webhook PSP public signé HMAC-SHA256 — J6 |
| GET | `/backoffice/disputes` | Litiges en cours (responsable/admin) — J6 |
| POST | `/backoffice/disputes/{id}/decide` | Trancher : `release` ou `refund` — J6 |
| POST | `/missions/{id}/call-token` | Jeton LiveKit audio (2 participants, mission active) — J7 |
| POST | `/webhooks/livekit` | Webhook LiveKit public (JWT `Authorization` + sha256 corps) — J7 |
| DELETE | `/me` | Anonymiser son compte (jetons révoqués, journal conservé) — J7 |

Règles clés : `address_private` n'est visible que par le client auteur
et, après attribution, par l'intervenant retenu ; une seule offre par
intervenant et par demande ; une seule mission par demande
(constraint UNIQUE + `lockForUpdate`) ; aucune réponse ne contient
d'e-mail ni de téléphone.

### J4 — suivi de mission, preuves et temps réel

- **Machine à états** (`MissionStateMachine`) : `attribuee → en_cours →
  preuve_deposee → en_route → livree → confirmee` (+ `annulee` depuis
  `attribuee`). Toute autre transition → 409. `livree → confirmee` est
  réservée au paiement (J6), non exposée.
- **Preuves** : 0–5 images par étape (JPEG/PNG/WebP, 5 Mo, MIME réel
  vérifié), ré-encodées par GD (EXIF/GPS supprimés), stockées sous UUID
  sur le disque privé `local` — jamais de chemin exposé.
- **Code de remise** : 6 chiffres généré par le client (mission
  `en_route`), stocké haché, valable 24 h, 5 tentatives max, usage
  unique ; le clair n'est renvoyé qu'une fois.
- **Temps réel** : Reverb diffuse `MissionStatusChanged` sur le canal
  privé `mission.{id}` après chaque transition ; authentification du
  canal sous `/api/v1/broadcasting/auth` (Sanctum, Bearer). Procédure
  d'abonnement : `guide-j4.md`.

### J5 — chat de mission et détection de contacts

- **Chat** : `GET`/`POST /missions/{id}/messages` pour les deux
  participants, ouvert dans les états `attribuee` → `livree`,
  lecture seule après `confirmee`/`annulee` (409 à l'envoi). 30/min
  par utilisateur. `MessageSent` est diffusé sur le canal privé
  `mission.{id}` après commit ; l'historique est paginé
  chronologiquement.
- **Politique chat** : `POST /me/chat-policy/accept` obligatoire avant
  le premier message — sinon 428.
- **Moteur de détection** (`ContactDetector`/`ContactGuard`, règles
  PHP sans service externe) : normalisation (NFKC, sans accents,
  homoglyphes, nombres en lettres FR/EN), 6 familles de règles
  (téléphone, e-mail, URL, réseaux, contact du responsable,
  contournement), score, décision `pass`/`mask`/`block`. **Le texte
  original n'est jamais stocké** : seuls les règles et le score vont
  dans `detections`. Branché sur tous les textes libres (messages,
  demandes, offres, notes d'étape, résolution d'alerte, motif de
  restriction) avec `warnings` dans les réponses.
- **Récidive** : ≥ `detection.max_hits` (3) détections sur
  `detection.window_days` (7 j) → restriction temporaire
  (`status = restreint`) + alerte `recidive`. Un responsable lève ou
  confirme via `/backoffice/users/{id}/restriction` (tracé dans
  `audit_logs`).
- **Back-office** : `GET /backoffice/alerts` (filtres `status`,
  `reason`), `POST .../handle` — jamais de texte exposé.
- **Mesures** : rappel 97,8 % / précision 100 % sur le corpus de 90
  messages (voir `docs/securite/detection-resultats.md`).

### J6 — paiement avec séquestre simulé

- **Machine à états** (`PaymentStateMachine`, 9 états) : `initie →
  attente_fonds → sequestre → versement_envoye →
  attente_confirmation → cloture` (+ `litige`, `rembourse`,
  `echoue`). `cloture` n'est jamais directe : double OTP (client
  puis intervenant) ou décision responsable. Transition
  impossible → 409 ; tout changement sous `lockForUpdate`.
- **Idempotence** : `POST /payments` exige `Idempotency-Key`
  (422 sinon) ; même clé → 200 et la MÊME réponse sans effet.
  Montant = prix de l'offre retenue, jamais fourni par le client.
- **Webhook PSP** : `POST /webhooks/psp` public, signé HMAC-SHA256
  (corps brut + `X-Timestamp` ±5 min, `hash_equals`), `event_id`
  unique — rejeu → 200 sans effet ; transition impossible → 200
  enregistré sans changement.
- **Litiges** : client depuis `sequestre`, client ou intervenant
  depuis `attente_confirmation` ; motif passé au ContactGuard ;
  décision back-office `release`/`refund` (commentaire + audit).
  Délai `dispute.delay_hours` (72 h) → alerte planifiée.
- **Journal** : `ledger_entries` en double entrée équilibrée,
  ajout seul (trigger anti-UPDATE/DELETE).
- **Simulateur** : `psp-simulator/` sur le réseau `app` sans port
  publié — scénarios `success`/`failed`/`delayed`/`replay`.
  En production : acteur de paiement agréé (conserver l'argent de
  tiers est réglementé).

### J7 — appels audio, WAF en blocage, sécurité

- **Appels audio** : `POST /missions/{id}/call-token` délivre un JWT
  LiveKit HS256 (5 min, audio seul, identité = pseudo, salle UUID non
  devinable dans `call_sessions`). `CallRequested` est diffusé sur le
  canal privé `mission.{id}` ; `POST /webhooks/livekit` (signature
  JWT + sha256 du corps) renseigne `ended_at` sur `room_finished`.
  Aucun enregistrement. En production : TURN pour masquer les IP
  (voir `docs/exploitation/deploiement.md` §3).
- **WAF** : `WAF_MODE=On` (CRS niveau 1, 853 règles). Contrôle :
  `scripts/waf-check.sh` (10 attaques → 403 + parcours complet OK),
  preuves dans `docs/securite/preuves-waf.md`.
- **Confidentialité** : `DELETE /me` anonymise le compte (pseudo,
  e-mail, téléphone remplacés, jetons révoqués) sans toucher au
  journal d'écritures ni aux missions clôturées. Un test parcourt
  TOUTES les routes API et vérifie qu'aucune réponse ne fuit
  l'e-mail/téléphone d'un autre utilisateur.
- **Dossier de sécurité** : `docs/securite/dossier-securite.md`
  (checklist complète avec preuves), menaces mises à jour.

## Pile technique

- **API** : PHP 8.4, Laravel 13, Sanctum, Reverb
- **Données** : PostgreSQL 18, Redis
- **Front-end** : React 19, TypeScript, Vite, Tailwind CSS, TanStack Query, PWA (Workbox)
- **Appels audio** : LiveKit (WebRTC)
- **Infrastructure** : Docker Compose, Nginx, WAF ModSecurity (OWASP CRS)
- **Qualité** : Pest, Vitest, Playwright, Lighthouse, Pint, Larastan, ESLint, gitleaks, Trivy
- **CI/CD** : GitHub Actions

Les versions exactes sont fixées dans `composer.json`, `package.json` et les images Docker.

## Structure du dépôt

```
relais-diaspora/
├── README.md
├── docker-compose.yml        pile de déploiement (image autonome)
├── docker-compose.dev.yml    surcharge développement (code monté + dev-deps)
├── backend/                  (J2) API Laravel
├── frontend/                 (J2) PWA React
├── psp-simulator/            (J6) simulateur de prestataire de paiement
├── docker/                   (J2) configuration Nginx et WAF
├── waf/                      exclusions CRS documentées
├── scripts/                  init-env, smoke-test, waf-check, check-openapi
└── .github/workflows/        ci.yml + deploy.yml
    docs/
    ├── api/
    │   ├── openapi.yaml      contrat d'API (39 opérations)
    │   └── bruno/            collection de requêtes + environnements
    ├── conception/           dictionnaire de données, MCD, MLD, ADR, guides J3-J6, guide E2E
    ├── exploitation/         déploiement, sauvegarde, retour arrière
    └── securite/             corpus, menaces, WAF, dossier de sécurité
```

## Branches

- `main` : version livrée (étiquette `v1.0` après fusion)
- `develop` : intégration des missions
- `backend/<sujet>-j<N>` / `frontend/<sujet>-j<N>` : branches de mission, une PR par mission

## Documentation

- Contrat d'API : [`docs/api/openapi.yaml`](docs/api/openapi.yaml)
- Dictionnaire de données : [`docs/conception/dictionnaire_de_donnees.md`](docs/conception/dictionnaire_de_donnees.md)
- Modèles et diagrammes (MCD, MLD, états) : [`docs/conception/relais_diaspora.drawio`](docs/conception/relais_diaspora.drawio)
- Corpus de détection de contacts : [`docs/securite/corpus_detection.xlsx`](docs/securite/corpus_detection.xlsx)
- Résultats du moteur de détection : [`docs/securite/detection-resultats.md`](docs/securite/detection-resultats.md)

## Règles de travail

- Aucune fusion de code sans relecture de l'autre membre du binôme.
- Aucun secret dans Git : les variables d'environnement vont dans `.env`, jamais commité.
- Le contrat `openapi.yaml` est mis à jour dans le même commit que la route concernée.
- Une tâche est terminée quand le code est relu, les tests passent, le contrat est à jour et la fonction tourne dans Docker.

## Usage d'assistants IA

Ce projet a été développé avec l'aide d'assistants IA (Devin, Cognition)
en pair-programming : génération de code, tests et documentation
encadrés par relecture humaine. L'ensemble du code est relu et les
tests exécutés localement avant chaque merge.

## Modules non réalisés

- **Notifications Web Push (F15)** : aucun endpoint de notifications ni
  envoi push dans l'API — la page `/notifications` du front est hors
  périmètre en attendant un module dédié (table, endpoints, consentement
  et service d'envoi).
- **Avis / évaluations (F16)** : le contrat ne prévoit ni endpoint de
  dépôt d'avis ni agrégat de notation — la note affichée sur le profil
  n'a pas de source de données réelle.

## Limites connues

- **Appels audio** : le jeton et les webhooks sont prouvés côté
  back-end ; l'appel réel entre deux navigateurs et le relais TURN
  (masquage des IP) ne sont pas testés — voir
  `docs/securite/dossier-securite.md` §5.
- **Paiement** : simulateur local uniquement ; une mise en production
  exige un acteur de paiement agréé.
- **HTTPS** : configuré pour le WAF mais non testé avec un vrai
  certificat (voir `docs/exploitation/deploiement.md` §3).
- **WebSocket** : la montée 101 est vérifiée à travers le WAF ;
  l'abonnement authentifié de bout en bout avec le front n'est pas
  testé (front hors de ce dépôt).
- **Suppression de compte** : anonymisation (pas effacement physique)
  pour préserver le journal d'écritures et les missions clôturées.

