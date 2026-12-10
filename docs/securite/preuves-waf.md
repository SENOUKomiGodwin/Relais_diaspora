# Preuves WAF — mode blocage (J7)

Date : 2026-12-10 · Image : `owasp/modsecurity-crs:4.25-nginx-lts` ·
`WAF_MODE=On`, `WAF_PARANOIA=1`, OWASP CRS 4.25.2, libmodsecurity 3.0.17.

Script de contrôle : `scripts/waf-check.sh` (curl + bash, sans
dépendance). Parcours légitime : `scripts/smoke-test.sh`.

## 1. Requêtes malveillantes → 403

| # | Requête | Attendu | Reçu |
|---|---------|---------|------|
| 1 | `GET /api/v1/requests?x=1' UNION SELECT NULL--` | 403 | **403** |
| 2 | `GET /api/v1/requests?x=1' OR '1'='1` | 403 | **403** |
| 3 | `GET /api/v1/requests?q=<script>alert(1)</script>` | 403 | **403** |
| 4 | `GET /api/v1/requests?q=<img src=x onerror=alert(1)>` | 403 | **403** |
| 5 | `GET /api/v1/files/..%2F..%2F..%2Fetc%2Fpasswd` | 403 | **403** |
| 6 | `GET /api/v1/../../../../etc/passwd` (`--path-as-is`) | 403 | **403** (nginx 400 en amont, jamais transmis) |
| 7 | `GET /api/v1/requests?x=1;cat /etc/passwd` | 403 | **403** |
| 8 | `GET /api/v1/requests?x=1' AND SLEEP(5)--` | 403 | **403** |
| 9 | `GET /api/v1/health` UA `sqlmap/1.7.11` | 403 | **403** |
| 10 | `GET /api/v1/health` UA `Nikto/2.1.6` | 403 | **403** |

Extrait de journal type (`docker compose logs waf`) :

```
ModSecurity: Access denied with code 403 (phase 2). Matched "Operator `Ge'
with parameter `5' against variable `TX:BLOCKING_INBOUND_ANOMALY_SCORE'
(Value: `20') ... [id "949110"] [msg "Inbound Anomaly Score Exceeded
(Total Score: 20)"] ... uri "/api/v1/requests?q=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E"
```

Règles CRS déclenchées observées : 942100/942160/942190/942360
( injection SQL), 941100/941120/941160/941390 (XSS), 932160
(traversée de chemin), 913100/932xxx (UA scanners), 949110
(évaluation du score d'anomalie — seuil 5).

## 2. Parcours légitime complet → tout passe

`bash scripts/waf-check.sh` : **10/10 attaques bloquées + 25/25
étapes OK**, code de sortie 0.

Étapes du parcours (`scripts/smoke-test.sh`, client = compte frais
inscrit par le script, intervenant = `livreur@demo.relais`) :

inscription → login + OTP → politique chat → publication d'une
demande `course` → offre → acceptation (mission `attribuee`) →
étapes `en_cours` / `preuve_deposee` (multipart image) /
`en_route` → code de remise généré + validé (`livree`) → message
de chat avec numéro masqué → paiement initié → webhook
`funds_received` → `sequestre` → OTP client → `versement_envoye`
→ webhook `payout_sent` → `attente_confirmation` → OTP
intervenant → `cloture` → mission `confirmee` → reçu 200.

**Aucun faux positif** : aucune exclusion n'a été nécessaire.
Le fichier `waf/crs-plugins/99-relais-exclusions.conf` reste vide
de règles (commentaires de justification uniquement) — il est
monté dans l'image sur `/opt/owasp-crs/plugins/` (inclusion
`plugins/*-after.conf`, APRÈS les règles CRS ; chemin confirmé
dans `/docker-entrypoint.d/94-activate-plugins.sh` et
`setup.conf` de l'image, pas deviné).

## 3. WebSocket à travers le WAF

```
curl -i "http://localhost:8080/app/<REVERB_APP_KEY>" \
  -H 'Connection: Upgrade' -H 'Upgrade: websocket' \
  -H 'Sec-WebSocket-Version: 13' -H 'Sec-WebSocket-Key: ...' \
  -H 'Sec-WebSocket-Protocol: reverb,v1.json'
→ HTTP/1.1 101 Switching Protocols
```

Le upgrade traverse le WAF sans règle déclenchée (vérifié en mode
`On`). La montée en charge applicative du canal (broadcast
authentifié) reste à valider avec le front — voir §5.

## 4. Incident constaté et NON lié au WAF

Des corps JSON contenant des octets **non UTF-8** (Latin-1, ex.
un `é` encodé 0xE9 par un client mal configuré) sont rejetés en
**400** par le parseur JSON de libmodsecurity
(`REQBODY_ERROR`, règle image `200002`) — avant d'atteindre
l'application. Un corps UTF-8 correct (y compris accents, CJK,
emoji) passe sans problème (vérifié : `é` → 201). Ce n'est donc
pas un faux positif WAF mais un garde-fou protocolaire : tout
client réel (navigateur, `fetch`) envoie de l'UTF-8. Conséquence
pour les tests : `scripts/smoke-test.sh` garde ses charges en
ASCII pur (un `curl` Git Bash/Windows peut transcoder un
littéral non-ASCII en Latin-1).

## 5. Non vérifié

- Appel audio réel entre deux navigateurs (nécessite le front) —
  côté back : jeton LiveKit signé, webhooks testés en Pest.
- Relais TURN : non déployé, non testé (voir
  `dossier-securite.md` § Appels et la config commentée dans
  `docker-compose.yml`).
- WebSocket de bout en bout avec le front (Pusher protocol
  authentifié) — seul le 101 de l'upgrade est prouvé ici.
- HTTPS/TLS : non actif en local (voir `docs/exploitation/`).
