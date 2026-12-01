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

> À compléter à partir de J2 (Docker Compose).

```bash
cp .env.example .env
docker compose up
```

Comptes de démonstration : _à compléter à J8_.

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
├── docker-compose.yml        (J2)
├── backend/                  (J2) API Laravel
├── frontend/                 (J2) PWA React
├── docker/                   (J2) configuration Nginx et WAF
├── .github/workflows/        (J2) pipeline CI
└── docs/
    ├── api/
    │   ├── openapi.yaml      contrat d'API
    │   └── bruno/            collection de requêtes
    ├── conception/           dictionnaire de données, MCD, MLD, diagrammes, ADR
    └── securite/             corpus de détection, menaces, preuves du WAF
```

## Documentation

- Contrat d'API : [`docs/api/openapi.yaml`](docs/api/openapi.yaml)
- Dictionnaire de données : [`docs/conception/dictionnaire_de_donnees.md`](docs/conception/dictionnaire_de_donnees.md)
- Modèles et diagrammes (MCD, MLD, états) : [`docs/conception/relais_diaspora_j1.drawio`](docs/conception/relais_diaspora_j1.drawio)
- Corpus de détection de contacts : [`docs/securite/corpus_detection.xlsx`](docs/securite/corpus_detection.xlsx)

## Règles de travail

- Aucune fusion de code sans relecture de l'autre membre du binôme.
- Aucun secret dans Git : les variables d'environnement vont dans `.env`, jamais commité.
- Le contrat `openapi.yaml` est mis à jour dans le même commit que la route concernée.
- Une tâche est terminée quand le code est relu, les tests passent, le contrat est à jour et la fonction tourne dans Docker.

## Avancement

| Jour | Thème | État |
|---|---|---|
| J1 | Conception | En cours |
| J2 | Socle, Docker, CI | À faire |
| J3 | Demandes et offres | À faire |
| J4 | Suivi et remise | À faire |
| J5 | Chat et détection | À faire |
| J6 | Paiement | À faire |
| J7 | Appels et qualité | À faire |
| J8 | Livraison et soutenance | À faire |