# PWA — installabilité et hors connexion

Relais Diaspora est une PWA installable, générée par `vite-plugin-pwa`
(mode `generateSW`, `registerType: "autoUpdate"`) dans
`frontend/vite.config.ts`. Le build de production sert `sw.js`,
`manifest.webmanifest` et les icônes depuis nginx.

## Checklist d'installabilité (vérifiée sur `http://localhost:8080`)

| Exigence | État | Détail |
|---|---|---|
| HTTPS ou localhost | ✅ | `http://localhost:8080` est un contexte sécurisé ; en production il **faudra HTTPS** (ou un domaine en `localhost`-like) — sans lui ni installation ni micro. |
| Manifeste lié | ✅ | `<link rel="manifest" href="/manifest.webmanifest">` injecté dans `index.html` ; `name` « Relais Diaspora », `short_name` « Relais », `lang: fr`. |
| Icônes 192 et 512 px | ✅ | `/pwa-192.png`, `/pwa-512.png` (purpose `any`) + `/pwa-maskable-512.png` (`maskable`) — toutes servies en 200. |
| `start_url` / `scope` | ✅ | `"/"` pour les deux ; `display: "standalone"` ; `theme_color #9A4B2B`, `background_color #F8FAFC`. |
| Service worker avec fetch | ✅ | `sw.js` (Workbox) pré-cache **60 entrées / ~1,36 Mo** ; `skipWaiting` + `clientsClaim` + `cleanupOutdatedCaches` ; `navigateFallbackDenylist` exclut `/api`, `/app`, `/assets` (le repli SPA ne sert jamais `index.html` à une API ou un asset). Désinscription automatique des SW en `npm run dev`. |
| Icône Apple | ✅ | `apple-touch-icon` → `/pwa-192.png`. |

Vérification réelle : `navigator.serviceWorker.ready` → scope
`http://localhost:8080/`, script `/sw.js`, état `activating` → `activated`
(auto-update). Chrome/Edge proposent l'installation depuis la barre
d'adresse ; Android Chrome via « Installer l'application » ; iOS Safari via
« Sur l'écran d'accueil » (iOS n'expose pas `beforeinstallprompt`).

## Tester le hors connexion

1. **Outils navigateur** : Chrome → onglet *Application* → *Service Workers*
   (statut « activé et à jour »), *Cache Storage* (précache Workbox),
   *Manifest* (icônes détectées). DevTools → *Network* → cocher
   **Offline** pour simuler la coupure.
2. **Dans l'app** : une fois la mission visitée en ligne, ses données sont
   mises en cache IndexedDB (`relais-offline`, lecture seule, 7 jours,
   par utilisateur — voir `src/lib/offline.ts`). Hors connexion :
   - bandeau « Vous êtes hors connexion » en haut de l'app ;
   - `/mission-offline` liste les missions en cache ;
   - les pages sans cache affichent `OfflinePage` (« page indisponible hors
     connexion ») ;
   - **toutes les actions d'écriture sont désactivées** (boutons/forms
     `disabled` via `useOnline`).
3. **Purge** : la déconnexion et toute réponse 401 vident IndexedDB
   (`purgeOfflineData`) — codes de remise, preuves, paiements et jetons ne
   sont **jamais** mis en cache.

## Limites connues

- **Micro/appel** : `getUserMedia` exige HTTPS **ou** localhost — l'appel
  audio LiveKit ne fonctionnera pas sur `http://` en production sans TLS.
- **Installation** : même exigence de contexte sécurisé ; sur iOS, pas de
  bannière `beforeinstallprompt` (ajout manuel à l'écran d'accueil).
- Le précache couvre les assets buildés ; les données restent derrière
  l'API ( IndexedDB ne sert que les missions déjà consultées).
