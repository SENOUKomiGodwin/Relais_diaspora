# Fiches de décision d'architecture (ADR)

| N°      | Décision                                                   | Statut  |
| ------- | ---------------------------------------------------------- | ------- |
| ADR-001 | Monolithe modulaire, API d'abord                           | Accepté |
| ADR-002 | Champs spécifiques des demandes en JSONB                   | Accepté |
| ADR-003 | Chat par l'API, Reverb en diffusion seulement              | Accepté |
| ADR-004 | Montants en entiers XOF, journal d'écritures en ajout seul | Accepté |
| ADR-005 | Fichiers de preuve privés servis par l'API (ré-encodage GD, droits par objet) | Accepté |
| ADR-006 | Code de remise : généré par le client, haché, à usage unique | Accepté |
| ADR-007 | Moteur de détection de contacts par règles, côté serveur, sans original conservé | Accepté |
| ADR-008 | Paiement : double entrée équilibrée et idempotence par clé | Accepté |

---

## ADR-001 · Monolithe modulaire, API d'abord

**Contexte.** Le projet doit être livré en 8 jours . Il couvre cinq domaines (Identité, Demandes, Messagerie, Modération, Paiement), et une application mobile utilisera la même API plus tard. Certaines opérations doivent être atomiques : créer une mission avec sa première étape, enregistrer un paiement avec ses écritures.

**Décision.** Une seule application Laravel, organisée en modules par domaine, avec quatre couches séparées : présentation, cas d'usage, domaine, infrastructure. Le déploiement lance plusieurs processus à partir du même code (API, Reverb, worker de files), mais il n'y a qu'une base de code et qu'une base de données. Toutes les fonctions passent par l'API REST `/api/v1`.

**Alternatives écartées.**

- _Microservices_ : transactions réparties, réseau et déploiement à gérer, Kubernetes hors périmètre. Coût trop élevé pour 8 jours.
- _Laravel classique sans modules_ : plus rapide au début, mais les domaines se mélangent et la règle « couches respectées » de la grille est difficile à prouver.

**Conséquences.**

- Les transactions PostgreSQL garantissent la cohérence (mission et étape, paiement et écritures).
- Un seul `docker compose up` suffit à lancer l'ensemble.
- Il faut de la discipline pour respecter les frontières entre modules (par exemple, un module n'appelle pas directement les modèles d'un autre).
- Les modules Paiement et Modération pourront être extraits plus tard si nécessaire.

---

## ADR-002 · Champs spécifiques des demandes en JSONB

**Contexte.** Il y a quatre types de demande (course, service, maison, construction). Ils partagent la plupart de leurs champs (titre, description, lieu, délai, budget) et ne diffèrent que par quelques champs propres. Le cahier des charges demande un seul moteur de demandes pour tenir les délais.

**Décision.** Une seule table `requests`. Les champs communs, utilisés pour filtrer, sont des colonnes (`type`, `budget_max_xof`, `deadline_at`, `status`). Les champs propres à un type sont dans une colonne `details` de type JSONB. Chaque type a sa propre classe de validation (`FormRequest`) qui définit les champs attendus. Les articles d'une course sont dans une table à part, `request_items`.

**Alternatives écartées.**

- _Une table par type_ : quatre tables, quatre contrôleurs, et des offres et missions à relier à quatre sources.
- _Une table avec de nombreuses colonnes nullables_ : la table devient confuse et chaque nouveau type la modifie.
- _Modèle EAV (entité, attribut, valeur)_ : requêtes lourdes et peu lisibles.

**Conséquences.**

- Le code des offres, des missions et du suivi est écrit une seule fois.
- La base n'impose pas de contraintes sur le contenu de `details` : la validation côté serveur est indispensable et doit être testée pour chaque type.
- Les requêtes sur le contenu du JSON sont possibles, avec un index GIN si besoin, mais ne servent pas dans la version 1.
- Ajouter un type de demande consiste à écrire une nouvelle classe de validation.

---

## ADR-003 · Chat par l'API, Reverb en diffusion seulement

**Contexte.** Chaque message doit être analysé côté serveur avant d'être diffusé, pour qu'aucun contact ne circule. Le WAF (ModSecurity) ne peut pas inspecter les messages échangés dans un WebSocket déjà ouvert, et la limitation de débit et le contrôle des droits doivent s'appliquer à chaque envoi.

**Décision.** L'envoi d'un message se fait par `POST /api/v1/missions/{id}/messages`. Cette requête passe par le WAF, la validation, le contrôle des droits (participant de la mission), la limitation de débit et le moteur de détection. Une fois le message traité, l'API le diffuse sur un canal privé de la mission via Reverb. Le WebSocket ne sert donc qu'à **recevoir**. Le message stocké et diffusé est la version masquée.

**Alternatives écartées.**

- _Envoi par WebSocket_ : contourne le WAF, oblige à refaire l'authentification, la limitation de débit et la détection dans le canal.
- _Sans temps réel (rafraîchissement régulier)_ : plus simple, mais l'expérience de chat est dégradée et la frise de suivi n'est pas en temps réel.

**Conséquences.**

- Un seul point d'entrée pour toutes les écritures, donc un seul endroit à tester et à protéger.
- Un aller-retour HTTP de plus à l'envoi, acceptable pour du chat.
- Le canal Reverb doit vérifier que l'utilisateur est bien participant de la mission avant de l'autoriser à écouter.
- L'ordre des messages est celui de la base de données.

---

## ADR-004 · Montants en entiers XOF, journal d'écritures en ajout seul

**Contexte.** Le franc CFA (XOF) s'utilise sans décimale. Les erreurs d'arrondi des nombres flottants sont inacceptables pour un séquestre, et le cahier des charges exige un journal d'écritures jamais modifié ni supprimé.

**Décision.** Tous les montants sont stockés en `bigint` (entiers XOF), avec une contrainte `CHECK (montant > 0)`. L'état d'un paiement est la somme de ses écritures dans `ledger_entries`, table en ajout seul : un trigger PostgreSQL refuse tout `UPDATE` et `DELETE`. Aucun calcul monétaire n'utilise de flottant.

**Alternatives écartées.**

- _`DECIMAL(12,2)`_ : les décimales sont inutiles en XOF et invitent à des erreurs de conversion.
- _Flottants_ : erreurs d'arrondi.
- _Solde modifié en place_ : aucune preuve de ce qui s'est passé, donc impossible de justifier une décision de litige.

**Conséquences.**

- Les calculs sont exacts et les tests de montants sont simples.
- Le journal sert de preuve en cas de litige et se vérifie par un test (débits égaux aux crédits sur un paiement clôturé).
- Une autre devise obligerait à ajouter une colonne de devise et des règles de conversion.
- Le trigger doit faire partie d'une migration testée, y compris un test qui vérifie qu'un `UPDATE` échoue.

---

## ADR-005 · Fichiers de preuve privés servis par l'API (ré-encodage GD, droits par objet)

**Contexte.** Les étapes de mission acceptent des photos et des reçus (preuves). Ces images peuvent contenir des métadonnées EXIF/GPS qui localiseraient précisément le client ou l'intervenant — contraire à la promesse « sans jamais échanger de contacts ». Elles ne doivent pas être accessibles publiquement : un identifiant deviné ne doit rien révéler.

**Décision.** Les preuves sont stockées sur le disque privé `local` (volume `app_storage`), sous un nom UUID généré — jamais le nom d'origine, jamais d'URL publique. Chaque image est **ré-encodée par GD** avant stockage : le ré-encodage supprime EXIF et GPS par construction. Le téléchargement ne passe que par `GET /api/v1/files/{id}`, qui vérifie les droits par objet (`MissionFilePolicy` : les deux participants de la mission) puis stream avec `Content-Type` contrôlé et `X-Content-Type-Options: nosniff`. Le type MIME réel est vérifié par `fileinfo` à l'envoi (JPEG/PNG/WebP, 5 Mo, 5 fichiers par étape).

**Alternatives écartées.**

- _Lien public ou URL signée_ : une URL fuitée (journal, historique, capture) donne accès au fichier sans contrôle.
- _Suppression des EXIF par parsing_ : fragile — chaque format a ses métadonnées ; le ré-encodage pixel par pixel est le seul moyen fiable de tout supprimer.
- _Stockage base64 en base_ : alourdit la base et complique le streaming.

**Conséquences.**

- Dépendance système `gd` ajoutée au Dockerfile (seule autorisée) — présente dans les images `dev` et `runtime`.
- Le `Content-Type` servi est la valeur contrôlée en base, jamais déduit du nom de fichier.
- Une étape `preuve_deposee` sans preuve valide est refusée en 422 : la preuve fait partie de la transition, pas d'un ajout ultérieur.

---

## ADR-006 · Code de remise : généré par le client, haché, à usage unique

**Contexte.** La transition `en_route → livree` doit prouver que le destinataire a réellement reçu la livraison, sans contact entre les parties. Un code suffit si l'intervenant ne peut ni le deviner ni le réutiliser.

**Décision.** Le **client** génère un code à 6 chiffres (`random_int`) quand la mission est `en_route` — c'est le destinataire qui reçoit la livraison et qui le communique à l'intervenant. Le code est stocké **haché** dans `delivery_code_hash` (comme un mot de passe), avec `delivery_code_expires_at` (24 h par défaut, `settings.delivery_code.ttl_hours`) et `delivery_code_attempts` à 0. Le clair n'est renvoyé qu'une fois, dans la réponse de génération — jamais journalisé, diffusé ni relu. La validation par l'intervenant : code faux/expiré → 422 et compteur +1 (commit hors transaction pour que l'échec ne l'annule pas) ; au-delà de `delivery_code.max_attempts` (5) → 429 et invalidation ; succès → mission `livree`, `delivered_at` posé, **hash effacé** (usage unique), étape créée. Un nouveau code invalide l'ancien.

**Alternatives écartées.**

- _Code généré par l'intervenant ou le serveur_ : ne prouve pas la remise — le fournisseur pourrait « se livrer à lui-même ».
- _Code stocké en clair_ : une fuite de base ou de sauvegarde donnerait des codes valides.
- _Lien de confirmation cliqué par le client_ : plus lourd (navigation, expiration de session) pour le même niveau de preuve ; le code fonctionne même sans smartphone du client sous la main.

**Conséquences.**

- Le client doit être joignable au moment de la remise pour communiquer le code — cohérent avec le scénario « la famille reçoit pour le diaspora ».
- Le compteur de tentatives est une donnée de sécurité : il doit survivre aux échecs (d'où l'UPDATE hors transaction dans `ValidateDeliveryCode`).
- La transition `livree → confirmee` reste réservée au paiement (J6) : la machine à états la connaît, aucune route ne l'expose.

---

## ADR-007 · Moteur de détection de contacts par règles, côté serveur, sans original conservé

**Contexte.** La plateforme doit empêcher tout échange de contacts (téléphone, e-mail, liens, réseaux sociaux) et de contournement, dans le chat comme dans tous les textes libres, sans service externe ni bibliothèque d'IA (cahier des charges). Le texte original d'un message piégé ne doit jamais être conservé : ni en base, ni dans les journaux, ni dans les événements.

**Décision.** Un moteur de règles en PHP pur (`App\Domains\Moderation\Application\Detection\ContactDetector`) applique la chaîne imposée : **normaliser** (minuscules, NFKC, sans accents, homoglyphes `O→0`/`l→1`/`S→5` dans les suites de chiffres, nombres en lettres FR/EN convertis en chiffres, séparateurs retirés), puis **règles** (6 classes : téléphone, e-mail, URL/domaine, réseau social, contact du responsable, contournement), **score**, **décision** (`pass` / `mask` / `block`, masquage par défaut), **journalisation**. Seules les règles déclenchées et le score sont stockés dans `detections` — jamais le texte. Le point d'entrée unique `ContactGuard` est branché sur tous les textes libres (messages, demandes, offres, notes d'étape, résolution d'alerte, motif de restriction) et centralise : refus des utilisateurs restreints (403), masquage + `warnings` dans les réponses, alertes back-office (`manager_contact`, `circumvention`, `recidive`), et restriction temporaire automatique au seuil `detection.max_hits` sur `detection.window_days`. Le numéro découpé sur plusieurs messages est reconstitué depuis les N derniers messages du même expéditeur (`detection.context_messages`, `detection.context_window_minutes`). Un humain (responsable/admin) décide ensuite de lever ou confirmer la restriction (`POST /backoffice/users/{id}/restriction`, tracé dans `audit_logs`).

**Alternatives écartées.**

- _Service externe ou classifieur IA_ : interdits par le cahier des charges, et enverraient le texte utilisateur à un tiers — contraire à la promesse de confidentialité.
- _Conserver le texte original pour modération_ : créerait une base de données de contacts en clair, exactement ce que la plateforme s'engage à ne pas avoir.
- _Blocage systématique (422) des contacts_ : un numéro coincé dans une description bloquerait toute la demande ; le masquage avertit sans punir l'utilisateur.

**Conséquences.**

- Le rappel dépend des règles : mesuré sur le corpus (voir `docs/securite/detection-resultats.md`), un message qui ne contient qu'un fragment de numéro reste indétectable seul — limite assumée et documentée.
- Chaque texte libre inspecté ajoute une requête de contexte (chat) et une écriture `detections` quand il y a détection : coût accepté, index `(user_id, created_at)` posé pour la récidive.
- La restriction automatique est une décision « à confirmer » : le délai (`restricted_until` = fenêtre de jours) et le fait qu'un humain doive lever ou confirmer sont les garde-fous.
- Le chat est ouvert à l'écriture dans les états `attribuee` à `livree`, en lecture seule après `confirmee`/`annulee` : la preuve de remise et la confirmation clôturent l'échange — « à confirmer » avec le front.

---

## ADR-008 · Paiement : journal en double entrée et idempotence par clé

**Contexte.** Le paiement avec séquestre simulé (J6) déplace des montants XOF entre trois comptes (client, séquestre, intervenant) et doit résister aux doubles clics, aux rejeux réseau et aux webhooks du PSP renvoyés en double. Le journal `ledger_entries` est en ajout seul (trigger PostgreSQL anti UPDATE/DELETE, ADR-004) : il doit rester cohérent même en cas d'erreur.

**Décision.**

- **Double entrée toujours équilibrée.** Chaque mouvement est écrit en DEUX lignes par `Ledger::record()` dans la même transaction que le changement de statut : `funds_received` (débit client / crédit séquestre), `payout` (débit séquestre / crédit intervenant), `refund` (débit séquestre / crédit client). Un paiement `cloture` ou `rembourse` a donc Σ débits = Σ crédits — vérifié par test sur chaque issue.
- **Idempotence à deux niveaux.** `payments.idempotency_key` UNIQUE : un double envoi (même clé) renvoie le MÊME paiement en 200 sans aucun effet, y compris en course (la contrainte rattrape, la réponse est relue). Côté PSP, `webhook_events.event_id` UNIQUE : un événement déjà traité est acquitté 200 sans effet — la détection se fait par un savepoint (transaction imbriquée) pour ne pas avorter la transaction PostgreSQL englobante.
- **Clôture jamais directe.** `cloture` n'est atteignable que par la double confirmation OTP (`attente_confirmation → cloture`, intervenant) ou par la décision d'un responsable sur litige (`litige → cloture`, `release`). La machine à états `PaymentStateMachine` est le seul endroit qui l'autorise.

**Alternatives écartées.**

- _Une seule ligne par mouvement (solde courant)_ : plus simple mais ne permet pas de vérifier l'équilibre ni de reconstituer l'historique — contraire à la finalité probatoire du journal.
- _Idempotence par réconciliation des montants_ : fragile (deux paiements du même montant seraient confondus) ; la clé explicite est la norme.

**Conséquences.**

- Le webhook PSP est public mais signé HMAC-SHA256 sur `timestamp.corps_brut` avec tolérance ±5 min et comparaison en temps constant ; un événement valide pour une transition impossible est enregistré (`processed_at`) sans changement de statut — à confirmer si le PSP doit être notifié d'un rejet métier.
- L'OTP de paiement est par paiement et par finalité (`release` client / `receipt` intervenant), haché dans le cache avec `otp.ttl_minutes`, à usage unique — distinct de l'OTP de connexion par utilisateur.
- En production, le séquestre réel exige un acteur de paiement agréé (activité réglementée) : le simulateur `psp-simulator/` ne couvre que le développement.
