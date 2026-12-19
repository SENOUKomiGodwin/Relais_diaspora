# Audit Lighthouse — accessibilité et performance

Audits réalisés sur la **version servie par Docker** (`http://localhost:8080`,
construction de production nginx), profil **mobile** (Lighthouse 13.9.1,
Chrome headless). Les pages authentifiées sont auditées avec la session
réelle injectée dans l'onglet via CDP — voir `scripts/lighthouse-audit.mjs`.

```bash
docker compose up -d
cd frontend && npm run test:e2e        # génère e2e/.auth/tokens.json (comptes jetables)
cd .. && node scripts/lighthouse-audit.mjs
```

Rapports JSON complets : `docs/qualite/lighthouse/<écran>.json`
(état « après ») et `docs/qualite/lighthouse-avant/<écran>.json`
(état « avant », bundle monolithique F3, reconstruit à l'identique pour
l'occasion dans un conteneur jetable sur le port 8081).

> Note : Lighthouse 13 a **supprimé la catégorie « PWA »** — l'installabilité
> est vérifiée manuellement dans `docs/qualite/pwa.md`. Le score « pwa=0 »
> des rapports JSON est un artefact de cette suppression, pas une régression.

## Scores

| Écran | | Perf | A11y | Bonnes pratiques | SEO |
|---|---|---|---|---|---|
| `/connexion` | avant | 65 | **100** | 100 | 92 |
| | après | 80 | **100** | 100 | 92 |
| `/accueil` | avant | 72 | **100** | 100 | 92 |
| | après | 82 | **100** | 100 | 92 |
| `/nouvelle-mission` | avant | 72 | **100** | 100 | 92 |
| | après | 80 | **100** | 100 | 92 |
| `/missions/:id` (détail) | avant | 70 | **100** | 100 | 92 |
| | après | 82 | **100** | 100 | 92 |
| `/missions/:id/chat` | avant | 75 | **100** | 100 | 92 |
| | après | 81 | **100** | 100 | 92 |
| `/responsable` (back-office) | avant | 73 | **100** | 100 | 92 |
| | après | 81 | **100** | 100 | 92 |

## Conclusion

- **Accessibilité ≥ 90 partout : oui — 100/100 sur les 6 écrans**,
  avant comme après (le socle F1–F3 était déjà conforme : libellés,
  contrastes, cibles tactiles, `aria-live` sur les erreurs).
- **Performance** : +7 à +15 points grâce au découpage par route
  (`React.lazy` + `Suspense`) — chunk initial `index-*.js` passé de
  **1 337 kB à 290 kB** (≈ 356 → 93 kB gzip). Le chunk `AudioCall`
  (577 kB, livekit-client) n'est chargé que sur la route d'appel.
- SEO 92 : identique avant/après — les métadonnées de la SPA sont
  statiques (pas de pré-rendu) ; hors périmètre F4.
- Correctifs a11y appliqués pendant F4 : voir l'historique des audits —
  aucun écart détecté, les pages héritées étaient déjà conformes.
