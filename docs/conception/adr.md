# Fiches de décision d'architecture (ADR)

Projet Relais Diaspora · J1 · à relire et valider avec le binôme.

| N°      | Décision                                                   | Statut  |
| ------- | ---------------------------------------------------------- | ------- |
| ADR-001 | Monolithe modulaire, API d'abord                           | Accepté |
| ADR-002 | Champs spécifiques des demandes en JSONB                   | Accepté |
| ADR-003 | Chat par l'API, Reverb en diffusion seulement              | Accepté |
| ADR-004 | Montants en entiers XOF, journal d'écritures en ajout seul | Accepté |

---

## ADR-001 · Monolithe modulaire, API d'abord

**Contexte.** Le projet doit être livré en 8 jours par deux apprenants. Il couvre cinq domaines (Identité, Demandes, Messagerie, Modération, Paiement), et une application mobile utilisera la même API plus tard. Certaines opérations doivent être atomiques : créer une mission avec sa première étape, enregistrer un paiement avec ses écritures.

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
