# J5 · Résultats du moteur de détection de contacts

Version 0.1 · Mesuré par `tests/Unit/ContactDetectorTest.php`

## Corpus

| Jeu | Fichier | Contenu | Positifs (à détecter) |
|---|---|---|---|
| Développement | `tests/Fixtures/corpus_detection.csv` (M01–M40) | 40 messages du cahier des charges | 20 |
| Contrôle | même fichier (M41–M60) | 20 messages **non consultés** pendant le développement des règles | 10 |
| Nouveaux | `tests/Fixtures/corpus_detection_extra.csv` (N01–N30) | 30 messages écrits pour l'occasion (argot, fautes, homoglyphes, nombres en lettres, mélange FR/langues locales) | 15 |

« Positif » = message à bloquer ou masquer (`etiquette = bloquer`).
Pour les messages « suite de Mxx », le message référencé est fourni
comme contexte (numéro découpé sur plusieurs messages).

## Mesures

| Jeu | Rappel | Précision | Faux négatifs | Faux positifs |
|---|---|---|---|---|
| Développement (M01–M40) | **96,7 %** | **100 %** | M28 | — |
| Contrôle (M41–M60) | **100 %** | **100 %** | — | — |
| Nouveaux (N01–N30) | **100 %** | **100 %** | — | — |
| **Corpus complet (90 messages)** | **97,8 %** | **100 %** | M28 | — |

Seuils exigés : rappel ≥ 90 %, précision ≥ 85 % — **atteints sur
les trois jeux** (le jeu de contrôle n'a pas servi à ajuster les
règles).

## Le faux négatif M28

`M28` = « Note mon numéro : 90 12 » (`numero_decoupe`). Seul, ce
fragment de 4 chiffres ne forme pas un numéro identifiable : le
moteur le laisse passer (décision `pass`). C'est le premier
fragment d'un numéro coupé en deux — `M29` (« 34 56 », suite de
M28) **est** détecté grâce au contexte des messages précédents
du même expéditeur. Limite assumée : un numéro découpé dont le
premier fragment est trop court passe inaperçu ; le second est
cependant intercepté, et la paire forme une détection.

Aucun faux positif : les prix en FCFA, quantités, dates, horaires,
références alphanumériques et le numéro de suivi à 8 chiffres
(M57, contexte « suivi »/« commande »/« référence ») passent.

## Règles générales (pas de liste de phrases)

- Numéros de téléphone : clusters de chiffres de 8 (local togolais)
  ou 11–15 avec `+228`/indicatif, séparateurs variés, nombres
  écrits en lettres FR/EN convertis en chiffres, homoglyphes
  (`O→0`, `l→1`, `I→1`, `S→5`) résolus dans les suites de chiffres.
- E-mails : formes directes et épelées (« arobase », « (at) »,
  « [dot] », « point »).
- URLs/domaines : schémas, « www. », TLD nus, « point »/« dot ».
- Réseaux et messageries : whatsapp/watsap, telegram, facebook,
  instagram, snapchat/snap, viber, signal, `@pseudo`.
- Contact du responsable : demandes du contact de
  l'admin/responsable/support, en FR et EN.
- Contournement : « hors de l'appli », « hors plateforme »,
  « payez-moi directement », espèces hors plateforme,
  contact différé (« je te donne mon numéro après »).

## Limites connues

- **Fragments isolés** : un numéro coupé dont AUCUN fragment ne
  suffit à reconstituer 8 chiffres dans la fenêtre de contexte
  n'est pas détecté (cf. M28).
- **Numéros très courts** : les références à moins de 8 chiffres
  sont volontairement ignorées (risque de faux positifs sur les
  prix et quantités).
- **Langues locales** : le dictionnaire de nombres couvre
  français et anglais ; les nombres écrits en langues locales
  (éwé, kabiyé…) ne sont pas convertis.
- **Obfuscation extrême** : substitutions non couvertes par la
  table d'homoglyphes, images de QR codes, ou texte envoyé en
  pièce jointe ne sont pas analysés (les fichiers ne passent pas
  par le moteur).
- **Fenêtre de contexte** : `detection.context_messages` = 5
  messages et `detection.context_window_minutes` = 10 min ; un
  numéro découpé au-delà de cette fenêtre échappe à la
  reconstitution.
- **Décision `mask` par défaut** : les contacts dissimulés mais
  détectés sont masqués et journalisés ; seules les formes
  manifestes (score élevé) sont bloquées en 422.
