# Tableau des menaces et parades (STRIDE)

Projet Relais Diaspora · J1 · version 0.1, à compléter avec le binôme.

**STRIDE** : S = usurpation d'identité · T = altération · R = répudiation (nier une action) · I = fuite d'information · D = déni de service · E = élévation de privilèges.

La colonne « Preuve » indique le test ou le livrable qui démontrera la parade. Elle sert de liste de contrôle pour le dossier de sécurité (livrable L5).

## Chat

| ID | STRIDE | Menace | Parade | Preuve |
|---|---|---|---|---|
| T01 | S | Un tiers écrit à la place d'un participant | Jeton Sanctum révocable, vérification que l'expéditeur est participant de la mission | Test d'accès interdit (403) |
| T02 | T | Altération d'un message après envoi | HTTPS, messages non modifiables, version masquée seule stockée | Test : aucune route de modification |
| T03 | R | Un utilisateur nie avoir écrit un message | Message horodaté avec `sender_id`, table sans modification | Lecture de la table `messages` |
| T04 | I | Fuite d'un numéro ou d'un e-mail dans le chat | Moteur de détection avant diffusion, texte masqué, alerte au responsable | Corpus : rappel ≥ 90 %, précision ≥ 85 % |
| T05 | I | Lecture de l'historique d'une autre mission | Policy par objet sur chaque route | Test d'accès interdit |
| T06 | D | Inondation de messages | Limitation de débit sur le chat (Redis) | Test de dépassement : 429 |
| T07 | E | Un utilisateur se fait passer pour un responsable ou demande son contact | Rôles vérifiés côté serveur, détection « contact du responsable », alerte | Messages M19 à M22 du corpus de détection |
| T08 | T | Injection de script (XSS) dans un message | Échappement par React, validation serveur, en-têtes CSP, WAF | Test : script de test refusé ou neutralisé |

## Appel audio

| ID | STRIDE | Menace | Parade | Preuve |
|---|---|---|---|---|
| T09 | S | Jeton d'appel volé ou partagé | Jeton court (5 min), lié à une mission et à un utilisateur | Test : jeton expiré refusé |
| T10 | I | Fuite d'adresse IP des participants | Relais TURN | Capture réseau : seules les adresses du relais sont visibles |
| T11 | I | Numéro ou e-mail exposé dans l'appel | Identité affichée sous pseudonyme, aucun numéro dans le jeton ni le nom de salle | Test sur le contenu du jeton |
| T12 | R | Contestation du contenu d'un appel | Aucun enregistrement ; début et fin consignés dans `call_sessions` | Lecture de la table |
| T13 | D | Saturation par des demandes de jeton | Limitation de débit sur `call-token` | Test de dépassement : 429 |
| T14 | E | Un tiers rejoint la salle | Jeton délivré aux seuls participants, nom de salle non devinable (UUID) | Test : non-participant, 403 |

## Paiement

| ID | STRIDE | Menace | Parade | Preuve |
|---|---|---|---|---|
| T15 | S | Faux webhook se faisant passer pour le prestataire | Signature HMAC et horodatage vérifiés | Test : signature invalide, 401 |
| T16 | T | Modification du montant ou du statut | Montant lu en base, états contrôlés côté serveur, journal en ajout seul avec trigger | Test : `UPDATE` du journal échoue |
| T17 | R | Contestation d'une confirmation | OTP simulé, référence du versement conservée, `audit_logs` | Lecture de `audit_logs` |
| T18 | I | Fuite de données de paiement dans les journaux | Aucun secret ni donnée sensible journalisé, droits par objet | Relecture des logs, test d'accès interdit |
| T19 | D | Double clic ou rejeu d'un webhook | Clé d'idempotence, `event_id` unique | Test : un seul effet |
| T20 | E | Un utilisateur se verse ou se rembourse lui-même | Seul un responsable tranche un litige, transitions non prévues refusées (409) | Test de toutes les transitions |
| T21 | T | Paiement clôturé sans double confirmation | Machine à états côté serveur | Test : clôture directe refusée (défaut bloquant évité) |

## API, fichiers et données

| ID | STRIDE | Menace | Parade | Preuve |
|---|---|---|---|---|
| T22 | I | L'API renvoie le téléphone ou l'e-mail d'un autre utilisateur | Ressources JSON sans ces champs | Test automatisé (défaut bloquant évité) |
| T23 | T | Injection SQL | ORM avec requêtes paramétrées, WAF | Requête de test refusée (403) par le WAF |
| T24 | T | Fichier piégé ou métadonnées de localisation dans une photo | Type et taille contrôlés, métadonnées supprimées, disque privé | Test d'envoi d'un fichier interdit |
| T25 | I | Accès à un fichier d'une autre mission | Fichiers servis après contrôle des droits | Test d'accès interdit |
| T26 | S | Attaque par force brute sur la connexion ou l'OTP | Limitation de débit, mots de passe hachés | Test de dépassement : 429 |
| T27 | I | Données personnelles conservées sans cadre | Consentement, finalité, durée de conservation, suppression (loi n° 2019-014) | Section du dossier de sécurité |
| T28 | I | Secret publié dans Git | `.env` ignoré, analyse gitleaks en CI | Pipeline vert |