# Tableau des menaces et parades (STRIDE)

Projet Relais Diaspora · J7

**STRIDE** : S = usurpation d'identité · T = altération · R = répudiation (nier une action) · I = fuite d'information · D = déni de service · E = élévation de privilèges.

La colonne « État » : **couvert** = parade implémentée ET prouvée (test/commande) ; **partiel** = parade en place mais preuve incomplète ; **non couvert** = parade absente ou non vérifiable ici.

## Chat

| ID | STRIDE | Menace | Parade | État | Preuve |
|---|---|---|---|---|---|
| T01 | S | Un tiers écrit à la place d'un participant | Jeton Sanctum révocable, vérification que l'expéditeur est participant de la mission | couvert | Tests `StoreMessageTest`/`IndexMessagesTest` (403 tiers) + balayage global `GlobalApiPrivacyTest` |
| T02 | T | Altération d'un message après envoi | HTTPS, messages non modifiables, version masquée seule stockée | couvert | Aucune route de modification n'existe (`routes/api.php`) |
| T03 | R | Un utilisateur nie avoir écrit un message | Message horodaté avec `sender_id`, table sans modification | couvert | `messages.sender_id` + horodatage ; lecture table |
| T04 | I | Fuite d'un numéro ou d'un e-mail dans le chat | Moteur de détection avant diffusion, texte masqué, alerte au responsable | couvert | `ContactGuardTest`, `SendMessageTest` (was_masked), corpus `detection-resultats.md` |
| T05 | I | Lecture de l'historique d'une autre mission | Policy par objet sur chaque route | couvert | Tests 403 tiers sur `/missions/{id}/messages` |
| T06 | D | Inondage de messages | Limitation de débit sur le chat (Redis) | couvert | `throttle:messages` 30/min ; test 429 |
| T07 | E | Usurpation de responsable / demande de son contact | Rôles vérifiés côté serveur, détection « contact du responsable », alerte | couvert | Corpus M19–M22 + `role:` middleware + `GlobalApiPrivacyTest` |
| T08 | T | Injection de script (XSS) dans un message | Échappement par React, validation serveur, en-têtes CSP, WAF | partiel | WAF bloque `<script>`/`onerror` (403, `preuves-waf.md`) ; CSP posée par nginx ; rendu front non testé ici (pas de front) |

## Appel audio

| ID | STRIDE | Menace | Parade | État | Preuve |
|---|---|---|---|---|---|
| T09 | S | Jeton d'appel volé ou partagé | Jeton court (5 min), lié à une mission et à un utilisateur | couvert | `CallTokenTest` : durée 300 s, `exp` vérifié, usage unique par session |
| T10 | I | Fuite d'adresse IP des participants | Relais TURN | **non couvert** | TURN non déployé ni testé (config commentée dans `docker-compose.yml`) ; en dev, WebRTC passe les IP — à traiter avant mise en production |
| T11 | I | Numéro ou e-mail exposé dans l'appel | Identité = UUID utilisateur, `name` = pseudo, salle = UUID | couvert | `CallTokenTest` : décodage JWT sans email/téléphone ; pseudo seulement |
| T12 | R | Contestation du contenu d'un appel | Aucun enregistrement ; début/fin dans `call_sessions` | couvert | `room_finished` → `ended_at` (`LiveKitWebhookTest`) ; pas de track recording configuré |
| T13 | D | Saturation par des demandes de jeton | Limitation de débit sur `call-token` | couvert | `throttle:call-token` 10/min ; test 429 |
| T14 | E | Un tiers rejoint la salle | Jeton délivré aux seuls participants, nom de salle UUID | couvert | `CallTokenTest` : tiers 403, mission inactive refusée ; webhook LiveKit 401 sans signature |

## Paiement

| ID | STRIDE | Menace | Parade | État | Preuve |
|---|---|---|---|---|---|
| T15 | S | Faux webhook se faisant passer pour le prestataire | Signature HMAC-SHA256 + horodatage ±5 min, `hash_equals` | couvert | `WebhookTest` : signature invalide 401, timestamp périmé 401 |
| T16 | T | Modification du montant ou du statut | Montant lu en base, états via `PaymentStateMachine`, journal ajout seul + trigger | couvert | Tests transitions 409 + trigger UPDATE/DELETE (`LedgerTriggerTest`) |
| T17 | R | Contestation d'une confirmation | OTP de paiement haché en cache, référence versement, `audit_logs` | couvert | `PaymentFlowTest`, `audit_logs` sur décisions de litige |
| T18 | I | Fuite de données de paiement dans les journaux | Aucun secret journalisé, droits par objet | couvert | `ShowPaymentTest` 403 tiers ; `GlobalApiPrivacyTest` |
| T19 | D | Double clic ou rejeu d'un webhook | `Idempotency-Key`, `event_id` unique | couvert | `IdempotencyTest`, `WebhookTest` rejeu → `duplicate:true` |
| T20 | E | Un utilisateur se verse ou se rembourse | Seul un responsable tranche, transitions non prévues 409 | couvert | `DisputeTest` : 403 non-responsable, release/refund tracés |
| T21 | T | Paiement clôturé sans double confirmation | Machine à états, OTP double | couvert | Test dédié « jamais cloture sans double confirmation » |

## API, fichiers et données

| ID | STRIDE | Menace | Parade | État | Preuve |
|---|---|---|---|---|---|
| T22 | I | L'API renvoie e-mail/téléphone d'un tiers | Ressources JSON sans ces champs + balayage global | couvert | `GlobalApiPrivacyTest` : TOUTES les routes API itérées, aucune coordonnée de tiers |
| T23 | T | Injection SQL | ORM paramétré + WAF CRS | couvert | Requêtes SQLi → 403 (`waf-check.sh`, `preuves-waf.md`) |
| T24 | T | Fichier piégé / EXIF GPS dans une photo | Type+taille contrôlés, ré-encodage GD (métadonnées perdues), disque privé | couvert | `StoreProofFileTest` : MIME refusé, dimensions max, stockage privé |
| T25 | I | Accès à un fichier d'une autre mission | Contrôle des droits avant service | couvert | `ShowFileTest` : 403 tiers |
| T26 | S | Force brute connexion/OTP | `throttle:auth` 5/min (IP+email), OTP hashé, usage unique | couvert | Tests 429 + `OtpServiceTest` |
| T27 | I | Données conservées sans cadre (loi 2019-014) | Consentement, finalité, durées par table, `DELETE /me` anonymise | couvert | `DeleteMeTest` + `dossier-securite.md` § Données personnelles |
| T28 | I | Secret publié dans Git | `.env` ignoré, gitleaks | couvert | `.gitignore` + gitleaks local (J6) ; en CI : à vérifier au merge |
| T29 | E | Route non protégée par rôle/objet | `role:` middleware, policies par objet, balayage global | couvert | `GlobalApiPrivacyTest` + tests 403 par domaine |

## Points restant « non couvert » / « partiel »

- **T10 (IP via TURN)** : non couvert — pas de TURN en local, à déployer en production.
- **T08 (XSS front)** : partiel — le WAF et les en-têtes sont prouvés ; le rendu React du front n'est pas dans ce dépôt.
