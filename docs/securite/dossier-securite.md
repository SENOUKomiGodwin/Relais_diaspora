# Dossier de sécurité — Relais Diaspora (J7)

Couvre la liste de contrôle du cahier des charges. Chaque chapitre
donne LA PREUVE (test Pest, commande, fichier). Menaces détaillées :
`menaces.md` (colonne « État »). Preuves WAF : `preuves-waf.md`.
Cadre légal : loi togolaise n° 2019-014 relative à la protection des
données personnelles.

## 1. Accès

| Exigence | Parade | Preuve |
|---|---|---|
| Mots de passe hachés | `Hash::make` (bcrypt/argon), jamais stockés ni journalisés | `RegisterUserTest`, revue `users.password` |
| Jetons révocables | Sanctum `createToken('api')`, `POST /auth/logout`, `DELETE /me` révoque tous les jetons | `DeleteMeTest`, `LogoutTest` |
| OTP de connexion | Code 6 chiffres hashé en base, expiration `otp.ttl_minutes`, usage unique, jamais renvoyé par l'API | `OtpServiceTest` ; logs locaux seulement (`OtpService.php`) |
| Droits par rôle | Middleware `role:client/intervenant/responsable,admin` sur les routes concernées | Tests 403 par rôle dans chaque domaine |
| Droits par objet | Policies (`MissionPolicy`, `PaymentPolicy`…) + `abort_unless` dans les cas d'usage | Tests « tiers → 403 » par route |
| Anonymisation | `DELETE /api/v1/me` : pseudo/e-mail/téléphone remplacés, jetons révoqués, historique et `ledger_entries` préservés | `DeleteMeTest` (anonymise, révoque, conserve le journal) |

## 2. Entrées

| Exigence | Parade | Preuve |
|---|---|---|
| Validation | FormRequests + enums + `PayloadRules` par type de demande ; `whereUuid` sur les paramètres | Tests 422 de validation dans chaque domaine |
| Injection SQL | Eloquent/Query Builder paramétré, aucune concaténation | WAF : requêtes SQLi → 403 (`waf-check.sh`) |
| XSS | API 100 % JSON (pas de HTML rendu côté serveur) ; en-têtes `X-Content-Type-Options: nosniff`, CSP côté nginx ; WAF CRS 941xxx | `waf-check.sh` : `<script>`, `onerror` → 403 ; `default.conf` nginx |
| CSRF | API sans cookie de session : jeton Bearer Sanctum, pas de surface CSRF | `config/cors.php`, absence de `VerifyCsrfToken` sur `api/*` |
| En-têtes | `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` (micro/caméra coupés hors self), HSTS commenté en attente TLS | `docker/nginx/default.conf` |
| Webhooks | PSP : HMAC-SHA256 corps brut + timestamp ±5 min + `hash_equals` ; LiveKit : JWT `sha256` du corps | `WebhookTest`, `LiveKitWebhookTest` |

## 3. Abus — limitation de débit

Toutes les limites sont dans `AppServiceProvider::boot()`
(`RateLimiter::for`), compteurs Redis. Tests 429 dédiés.

| Route / famille | Limite | Clé |
|---|---|---|
| `POST /auth/login` (+ OTP) | 5/min | IP + e-mail |
| `POST /requests` | 10/min | utilisateur |
| `POST /requests/{id}/offers` | 20/min | utilisateur |
| `POST /missions/{id}/steps` | 10/min | utilisateur |
| `POST /missions/{id}/delivery-code[/validate]` | 10/min | utilisateur |
| `POST /missions/{id}/messages` | 30/min | utilisateur |
| `POST /payments`, `/payments/{id}/dispute` | 10/min | utilisateur |
| `POST /payments/{id}/otp`, `/confirm` | 10/min | utilisateur + paiement |
| `POST /missions/{id}/call-token` | 10/min | utilisateur |
| `POST /webhooks/psp`, `/webhooks/livekit` | 60/min | IP |

## 4. Pare-feu

- **WAF frontal unique** : `owasp/modsecurity-crs:4.25-nginx-lts`,
  `MODSEC_RULE_ENGINE=On`, `PARANOIA=1` (423→853 règles chargées).
  Seul port publié : `${WAF_HTTP_PORT:-8080}`.
- Architecture : `waf → nginx → {api, reverb, livekit}` ; `nginx`,
  `api`, `worker`, `scheduler`, `reverb` sans port publié ;
  `postgres`/`redis` sur réseau `data` **interne** ; `psp-simulator`
  sans port publié.
- Preuves : `preuves-waf.md` (10 attaques → 403, parcours complet
  25 étapes OK, WebSocket 101, aucune exclusion nécessaire).
- TLS : non actif en local. Configuration préparée (variables,
  montage certificats, commentaire 443→8443 dans
  `docker-compose.yml`) — voir `docs/exploitation/deploiement.md`.

## 5. Fichiers et secrets

| Exigence | Parade | Preuve |
|---|---|---|
| Secrets hors Git | `.env` ignoré ; tous les secrets par variables d'environnement | `.gitignore`, `.env.example` sans valeur |
| Fichiers privés | Uploads en `storage/app/private`, servis via `GET /files/{id}` après policy | `ShowFileTest` |
| Preuves images | MIME réel vérifié, ≤ 5 Mo, ≤ 4096 px, **ré-encodage GD** (EXIF/GPS supprimés), nom stocké non parlant | `StoreProofFileTest` |
| Secrets dans les logs | OTP jamais journalisé hors `local`/`testing` ; webhooks ne loggent ni corps ni secret | Relecture `OtpService`, `PaymentOtp`, `ProcessPspWebhook` |

## 6. Menaces

Voir `menaces.md` : 29 menaces STRIDE classées. **28 couvertes**,
1 partielle (T08 XSS — côté front hors dépôt), 1 non couverte
(T10 TURN — à déployer en production).

## 7. Données personnelles (loi n° 2019-014)

- **Consentement** : `consent` obligatoire à l'inscription
  (`RegisterRequest` `accepted`) ; politique chat acceptée avant le
  premier message (`chat_policy_accepted_at`).
- **Finalité** : mise en relation client/intervenant pour des
  missions ; modération anti-contournement ; paiement séquestre.
- **Durée de conservation proposée** (à valider avec le binôme —
  décision « à confirmer ») :

| Table | Données | Durée proposée | Base légale / remarque |
|---|---|---|---|
| `users` | pseudo, e-mail, téléphone, mot de passe | Vie du compte ; anonymisée à `DELETE /me` | Exécution du service |
| `provider_profiles` | statut, kind | Vie du compte | Idem |
| `requests`, `offers`, `missions`, `mission_steps`, `messages` | contenu des missions | Durée de la mission + **3 ans** (preuve/prestation) | Exécution du service |
| `files` (preuves) | images ré-encodées | **1 an** après `cloture`/`annulee` de la mission | Limitation |
| `payments`, `ledger_entries`, `disputes` | montants, statuts, OTP hashés | **10 ans** (obligations comptables/fiscales) | Obligation légale — jamais anonymisées |
| `webhook_events` | payload signé | 90 jours | Exploitation/preuve |
| `detections`, `alerts`, `audit_logs` | modération, traces | 1 an | Intérêt légitime |
| `call_sessions` | début/fin, aucun contenu | 1 an | Preuve de service ; **aucun enregistrement audio** |
| `settings` | configuration | Permanente | — |

- **Suppression** : `DELETE /api/v1/me` anonymise le compte de
  l'appelant (pseudo, e-mail, téléphone remplacés par des valeurs
  techniques, jetons Sanctum révoqués). Le journal
  `ledger_entries`, les missions clôturées et les traces de
  modération sont conservés (obligation légale / preuve) —
  documenté et testé dans `DeleteMeTest`.
- **Transferts** : aucun tiers hors infrastructure propre ; le
  futur PSP agréé et le relais TURN sont des sous-traitants à
  déclarer le jour de la mise en production.

## 8. Limites connues

- OTP et codes de remise **simulés** (pas de SMS réel) — à brancher
  sur un agrégateur SMS en production.
- WAF inspecte les corps JSON ; un corps non UTF-8 est rejeté en
  400 (comportement voulu, documenté dans `preuves-waf.md` §4).
- TURN non déployé : les IP peuvent transiter en P2P local —
  imperatif avant production (T10).
- HTTPS non testé (pas de certificat réel en local).
