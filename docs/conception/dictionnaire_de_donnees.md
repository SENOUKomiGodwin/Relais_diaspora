# Relais Diaspora · Dictionnaire de données

Version 0.1 · J1 · Back-end

## Conventions

- **Clés primaires** : `uuid` (jamais d'entier séquentiel exposé par l'API), sauf `audit_logs` et `settings`.
- **Horodatage** : `timestamptz`, en UTC. Toutes les tables ont `created_at`. Seules les tables modifiables ont `updated_at`.
- **Montants** : `bigint`, en FCFA (XOF), sans décimale. Toujours `CHECK (montant > 0)`.
- **Énumérations** : `varchar` avec `CHECK`, ou type enum PostgreSQL. Valeurs listées en fin de document.
- **Données privées** : `users.email` et `users.phone` ne figurent dans aucune ressource JSON de l'API. Un test automatisé le prouve.
- **Suppression** : pas de `soft delete` par défaut. Pour la loi 2019-014, une procédure d'anonymisation du compte remplace e-mail, téléphone et pseudo.

## 1. Identité

### users

Comptes de tous les rôles.

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| id | uuid | PK | Identifiant |
| pseudo | varchar(40) | UNIQUE, NOT NULL | Nom affiché aux autres utilisateurs |
| email | varchar(255) | UNIQUE, NOT NULL | **Privé.** Connexion uniquement |
| phone | varchar(20) | UNIQUE, NOT NULL | **Privé.** OTP simulé uniquement |
| password | varchar(255) | NOT NULL | Hash (bcrypt ou argon2) |
| role | varchar(20) | NOT NULL, CHECK | client, intervenant, responsable, admin |
| status | varchar(20) | NOT NULL, défaut `en_attente` | en_attente, actif, restreint, suspendu |
| otp_hash | varchar(255) | NULL | Hash du code OTP en cours |
| otp_expires_at | timestamptz | NULL | Expiration de l'OTP |
| consent_at | timestamptz | NOT NULL | Date du consentement (loi 2019-014) |
| chat_policy_accepted_at | timestamptz | NULL | Acceptation de la politique anti-contournement du chat (J5) ; NULL = 428 à l'envoi d'un message |
| restricted_until | timestamptz | NULL | Fin de restriction après récidive |
| created_at, updated_at | timestamptz | NOT NULL | |

### provider_profiles

Relation 1-1 avec `users` pour les intervenants.

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| user_id | uuid | PK, FK users | Intervenant |
| kind | varchar(20) | NOT NULL, CHECK | livreur, prestataire, gardien |
| id_document_file_id | uuid | FK files, NULL | Pièce fictive jointe |
| validation_status | varchar(20) | NOT NULL, défaut `en_attente` | en_attente, valide, refuse |
| validated_by | uuid | FK users, NULL | Responsable qui a décidé |
| validated_at | timestamptz | NULL | Date de la décision |
| rejection_reason | text | NULL | Motif en cas de refus |
| created_at, updated_at | timestamptz | NOT NULL | |

## 2. Demandes et offres

### requests

Moteur unique pour les quatre types de demande.

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| id | uuid | PK | |
| client_id | uuid | FK users, NOT NULL | Auteur |
| type | varchar(20) | NOT NULL, CHECK | course, service, maison, construction |
| title | varchar(120) | NOT NULL | Analysé par le moteur de détection |
| description | text | NOT NULL | Analysé par le moteur de détection |
| location_public | varchar(120) | NOT NULL | Quartier ou ville, visible de tous |
| address_private | text | NULL | Adresse exacte, visible seulement après choix d'une offre |
| deadline_at | timestamptz | NULL | Délai souhaité |
| budget_max_xof | bigint | NULL, CHECK > 0 | Budget plafond |
| status | varchar(20) | NOT NULL, défaut `publiee` | publiee, attribuee, cloturee, annulee |
| details | jsonb | NOT NULL, défaut `{}` | Champs propres au type (validés par FormRequest) |
| created_at, updated_at | timestamptz | NOT NULL | |

Index : `(type, status)`, `(client_id)`.

### request_items

Lignes d'articles pour les courses.

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| id | uuid | PK | |
| request_id | uuid | FK requests, ON DELETE CASCADE | |
| label | varchar(120) | NOT NULL | Article |
| quantity | integer | NOT NULL, CHECK > 0 | Quantité |
| unit_price_max_xof | bigint | NULL, CHECK > 0 | Prix unitaire plafond |
| created_at | timestamptz | NOT NULL | |

### offers

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| id | uuid | PK | |
| request_id | uuid | FK requests, NOT NULL | |
| provider_id | uuid | FK users, NOT NULL | Intervenant validé uniquement |
| price_xof | bigint | NOT NULL, CHECK > 0 | Prix proposé |
| delay_hours | integer | NOT NULL, CHECK > 0 | Délai proposé |
| message | text | NULL | Texte masqué par la détection |
| status | varchar(20) | NOT NULL, défaut `en_attente` | en_attente, acceptee, refusee, retiree |
| created_at, updated_at | timestamptz | NOT NULL | |

Contrainte : `UNIQUE (request_id, provider_id)`.

## 3. Mission et suivi

### missions

Créée quand le client accepte une offre.

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| id | uuid | PK | |
| request_id | uuid | FK requests, UNIQUE | Au plus une mission par demande |
| offer_id | uuid | FK offers, UNIQUE | Offre retenue |
| client_id | uuid | FK users, NOT NULL | Dénormalisé pour les droits |
| provider_id | uuid | FK users, NOT NULL | Dénormalisé pour les droits |
| status | varchar(20) | NOT NULL | Voir énumération `mission_status` |
| delivery_code_hash | varchar(255) | NULL | Hash du code de remise à usage unique |
| delivery_code_expires_at | timestamptz | NULL | Expiration du code |
| delivery_code_attempts | smallint | NOT NULL, défaut 0 | Limite les essais |
| delivered_at | timestamptz | NULL | |
| confirmed_at | timestamptz | NULL | |
| cancelled_at | timestamptz | NULL | |
| created_at, updated_at | timestamptz | NOT NULL | |

### mission_steps

Historique des étapes. Table en ajout seul. Une première étape `attribuee` est créée avec la mission, dans la même transaction.

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| id | uuid | PK | |
| mission_id | uuid | FK missions, NOT NULL | |
| status | varchar(20) | NOT NULL | Statut atteint (même énumération que la mission) |
| actor_id | uuid | FK users, NOT NULL | Qui a déclaré l'étape |
| note | text | NULL | Texte masqué par la détection |
| proof_file_id | uuid | FK files, NULL | Première preuve, conservée pour l'historique. Les preuves complètes sont dans `mission_step_files` |
| created_at | timestamptz | NOT NULL | Horodatage de l'étape |

### mission_step_files

Liaison N-N entre une étape et ses preuves (0 à 5 fichiers par étape). Table en ajout seul. Elle vient de l'association PROUVER du MCD (0,n de chaque côté).

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| id | uuid | PK, défaut `gen_random_uuid()` | Le défaut PostgreSQL évite d'envoyer un identifiant lors d'un `attach()` Eloquent |
| mission_step_id | uuid | FK mission_steps, NOT NULL | Étape |
| file_id | uuid | FK files, NOT NULL | Fichier de preuve |
| created_at | timestamptz | NOT NULL, défaut maintenant | Pas de `updated_at` |

Contrainte : `UNIQUE (mission_step_id, file_id)`.

### files

Fichiers privés. Servis uniquement après contrôle des droits.

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| id | uuid | PK | |
| owner_id | uuid | FK users, NOT NULL | Auteur du dépôt |
| mission_id | uuid | FK missions, NULL | Mission concernée |
| kind | varchar(20) | NOT NULL, CHECK | proof, receipt, id_document, report |
| disk_path | varchar(255) | NOT NULL | Chemin sur le disque privé |
| mime_type | varchar(100) | NOT NULL | Type contrôlé (liste blanche) |
| size_bytes | integer | NOT NULL, CHECK > 0 | Taille contrôlée |
| sha256 | char(64) | NOT NULL | Empreinte |
| created_at | timestamptz | NOT NULL | |

## 4. Messagerie et modération

### messages

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| id | uuid | PK | |
| mission_id | uuid | FK missions, NOT NULL | |
| sender_id | uuid | FK users, NOT NULL | Doit être client ou intervenant de la mission |
| body | text | NOT NULL | **Texte masqué uniquement.** Le texte original n'est pas conservé |
| was_masked | boolean | NOT NULL, défaut false | |
| detection_id | uuid | FK detections, NULL | |
| created_at | timestamptz | NOT NULL | |

Index : `(mission_id, created_at)`.

### detections

Journal des décisions du moteur de détection.

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| id | uuid | PK | |
| user_id | uuid | FK users, NOT NULL | Auteur du texte |
| source_type | varchar(20) | NOT NULL, CHECK | message, request, offer, profile, comment, step_note, alert_resolution, dispute |
| source_id | uuid | NULL | Objet concerné |
| score | smallint | NOT NULL, CHECK 0 à 100 | Score calculé |
| decision | varchar(10) | NOT NULL, CHECK | pass, mask, block |
| rules | jsonb | NOT NULL, défaut `[]` | Règles déclenchées (pas le texte original) |
| created_at | timestamptz | NOT NULL | |

Index : `(user_id, created_at)` pour compter les récidives sur 7 jours.

### alerts

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| id | uuid | PK | |
| detection_id | uuid | FK detections, NULL | |
| user_id | uuid | FK users, NOT NULL | Utilisateur concerné |
| payment_id | uuid | FK payments, NULL | J6 : alerte de retard de confirmation d'un paiement |
| reason | varchar(30) | NOT NULL, CHECK | contact, manager_contact, circumvention, recidive, litige |
| status | varchar(20) | NOT NULL, défaut `ouverte` | ouverte, en_cours, traitee |
| handled_by | uuid | FK users, NULL | Responsable |
| handled_at | timestamptz | NULL | |
| resolution | text | NULL | Décision humaine |
| created_at | timestamptz | NOT NULL | |

### call_sessions

Le jeton LiveKit n'est pas stocké.

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| id | uuid | PK | |
| mission_id | uuid | FK missions, NOT NULL | |
| room_name | varchar(100) | NOT NULL | Salle LiveKit |
| started_by | uuid | FK users, NOT NULL | |
| started_at | timestamptz | NOT NULL | |
| ended_at | timestamptz | NULL | Aucun enregistrement audio |

## 5. Paiement

### payments

Un paiement actif au plus par mission (voir index unique partiel). Les paiements `echoue` ou `rembourse` restent en historique.

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| id | uuid | PK | |
| mission_id | uuid | FK missions, NOT NULL | |
| payer_id | uuid | FK users, NOT NULL | Client |
| amount_xof | bigint | NOT NULL, CHECK > 0 | Montant en FCFA |
| status | varchar(30) | NOT NULL | Voir énumération `payment_status` |
| idempotency_key | varchar(100) | UNIQUE, NOT NULL | Un double clic ne crée qu'un paiement |
| psp_reference | varchar(100) | NULL | Référence du simulateur de prestataire |
| payout_reference | varchar(100) | NULL | Preuve ou référence du versement |
| client_confirmed_at | timestamptz | NULL | Remise validée par le client |
| provider_confirmed_at | timestamptz | NULL | Réception confirmée par l'intervenant |
| confirmation_deadline_at | timestamptz | NULL | Échéance de 72 h (paramétrable) |
| created_at, updated_at | timestamptz | NOT NULL | |

Index unique partiel :

```sql
CREATE UNIQUE INDEX one_active_payment_per_mission
ON payments (mission_id)
WHERE status NOT IN ('echoue', 'rembourse');
```

### ledger_entries

Journal d'écritures en ajout seul. Un trigger PostgreSQL refuse `UPDATE` et `DELETE`. Pour un paiement clôturé, la somme des débits égale la somme des crédits.

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| id | uuid | PK | |
| payment_id | uuid | FK payments, NOT NULL | |
| account | varchar(20) | NOT NULL, CHECK | client, escrow, provider |
| direction | varchar(6) | NOT NULL, CHECK | debit, credit |
| amount_xof | bigint | NOT NULL, CHECK > 0 | |
| reason | varchar(50) | NOT NULL | Ex. : funds_received, payout, refund |
| created_at | timestamptz | NOT NULL | Pas de `updated_at` |

### webhook_events

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| id | uuid | PK | |
| event_id | varchar(100) | UNIQUE, NOT NULL | Identifiant fourni par le simulateur (idempotence) |
| payment_id | uuid | FK payments, NULL | |
| type | varchar(30) | NOT NULL | funds_received, payout_sent, failed |
| payload | jsonb | NOT NULL | Corps reçu |
| signature_valid | boolean | NOT NULL | Résultat de la vérification HMAC et de l'horodatage |
| received_at | timestamptz | NOT NULL | |
| processed_at | timestamptz | NULL | Rempli une seule fois |

### disputes

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| id | uuid | PK | |
| payment_id | uuid | FK payments, UNIQUE | Au plus un litige par paiement |
| opened_by | uuid | FK users, NOT NULL | |
| reason | text | NOT NULL | Texte masqué par la détection |
| status | varchar(20) | NOT NULL, défaut `ouvert` | ouvert, tranche |
| decision | varchar(10) | NULL, CHECK | release, refund |
| decided_by | uuid | FK users, NULL | Responsable |
| decided_at | timestamptz | NULL | |
| comment | text | NULL | Justification tracée |
| created_at | timestamptz | NOT NULL | |

## 6. Transverse

### reviews (priorité S)

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| id | uuid | PK | |
| mission_id | uuid | FK missions, NOT NULL | Mission clôturée uniquement |
| author_id | uuid | FK users, NOT NULL | |
| target_id | uuid | FK users, NOT NULL | |
| rating | smallint | NOT NULL, CHECK 1 à 5 | |
| comment | text | NULL | Masqué par la détection |
| created_at | timestamptz | NOT NULL | |

Contrainte : `UNIQUE (mission_id, author_id)`.

### audit_logs

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| id | bigint | PK, identity | |
| actor_id | uuid | FK users, NULL | NULL pour une action système |
| action | varchar(50) | NOT NULL | Ex. : provider.validated, dispute.decided |
| subject_type | varchar(30) | NOT NULL | |
| subject_id | uuid | NULL | |
| metadata | jsonb | NOT NULL, défaut `{}` | Sans donnée personnelle |
| created_at | timestamptz | NOT NULL | |

### settings

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| key | varchar(80) | PK | |
| value | jsonb | NOT NULL | |
| description | text | NULL | |
| updated_at | timestamptz | NOT NULL | |

Valeurs initiales (seeder) :

| key | value | Rôle |
|---|---|---|
| detection.max_hits | 3 | Détections avant restriction |
| detection.window_days | 7 | Fenêtre de comptage |
| dispute.delay_hours | 72 | Délai avant litige pour non-réception |
| otp.ttl_minutes | 5 | Durée de vie d'un OTP |
| delivery_code.max_attempts | 5 | Essais du code de remise |
| delivery_code.ttl_hours | 24 | Durée de validité du code de remise (à confirmer, ajouté en J4) |

### Tables fournies par Laravel

`personal_access_tokens` (Sanctum), `failed_jobs` et `migrations`. Elles ne sont pas détaillées ici.

## 7. Énumérations

| Énumération | Valeurs |
|---|---|
| mission_status | publiee, attribuee, en_cours, preuve_deposee, en_route, livree, confirmee, annulee |
| payment_status | initie, attente_fonds, sequestre, versement_envoye, attente_confirmation, cloture, litige, rembourse, echoue |
| request_type | course, service, maison, construction |
| user_role | client, intervenant, responsable, admin |

## 8. Règles d'intégrité hors SQL

- La création d'une mission et de sa première étape `attribuee` se fait dans une seule transaction.
- `address_private` n'est renvoyée qu'au client et à l'intervenant dont l'offre est acceptée.
- Seul un intervenant avec `validation_status = valide` peut déposer une offre.
- Un message n'est accepté que d'un participant de la mission. La détection passe avant l'enregistrement.
- Un paiement ne passe à `cloture` qu'avec la double confirmation, ou après décision d'un responsable.
- Toute transition d'état hors de la machine à états est refusée avec une erreur 409.

## 9. Points à valider avec le binôme

- Les champs de `details` à prévoir pour chaque type de demande (en lien avec les formulaires du front-end).
- Les statuts affichés dans la frise, qui doivent suivre `mission_status`.
- La durée de conservation des données par table (loi 2019-014), à inscrire dans le dossier de sécurité.