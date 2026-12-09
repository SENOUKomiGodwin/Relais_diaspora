<?php

namespace App\Domains\Moderation\Application\Detection\Rules;

use App\Domains\Moderation\Application\Detection\Hit;
use App\Domains\Moderation\Application\Detection\NormalizedText;
use App\Domains\Moderation\Application\Detection\NumberWords;
use App\Domains\Moderation\Application\Detection\Rule;

/**
 * Numéros de téléphone, y compris déguisés.
 *
 * Fonctionnement :
 * 1. le texte normalisé est découpé en « clusters » numériques —
 *    suites de chiffres, séparateurs (espace, point, tiret, barre,
 *    barre oblique, parenthèses, +) et mots-nombres ou lettres
 *    homoglypes, interrompues par tout autre caractère ;
 * 2. chaque cluster produit un flot de chiffres : les nombres en
 *    lettres sont convertis (NumberWords), les lettres homoglypes
 *    remplacées (o→0, l/i→1, z→2) — UNIQUEMENT dans ces suites ;
 * 3. un cluster est un téléphone s'il forme 8 chiffres (format
 *    local togolais) ou un format international (+228, 00228,
 *    ou tout numéro avec « + » de 9 à 15 chiffres) ;
 * 4. exclusions : dates, contextes de référence
 *    (« suivi », « commande », « reçu », « code »…), montants
 *    en FCFA, et numéro découpé sur plusieurs messages du même
 *    expéditeur (contexte fourni par ContactGuard).
 */
final class PhoneNumberRule implements Rule
{
    /** Séparateurs tolérés à l'intérieur d'un numéro. */
    private const SEPARATORS = " \t\n\r.-_/\\+()";

    /** Lettres homoglypes → chiffre, uniquement en suite numérique. */
    private const HOMOGLYPHS = ['o' => '0', 'l' => '1', 'i' => '1', 'z' => '2'];

    /**
     * Mots indiquant un numéro de RÉFÉRENCE plutôt qu'un contact :
     * « numéro de suivi », « commande », « reçu », « code »…
     */
    private const REFERENCE_WORDS = '/suivi|commande|order|tracking|reference|recu|recette|facture|devis|bordereau|colis|envoi|mission|code|repere|piece|invoice|receipt/i';

    /** Mots indiquant une intention de contact / numéro de téléphone. */
    private const INTENT_WORDS = '/numero|number|tel|telephone|phone|mobile|whatsapp|contact|appelle|call|joindre|sms|msg|ecris|write|dial/i';

    /** Unités monétaires : un grand nombre suivi de FCFA n'est pas un téléphone. */
    private const MONEY_WORDS = '/fcfa|francs?|cfa|xof|euros?\b/i';

    public function name(): string
    {
        return 'phone_number';
    }

    public function weight(): int
    {
        return 70;
    }

    public function label(): string
    {
        return 'numéro de téléphone';
    }

    /**
     * @param  array{digits?: string}  $context  chiffres du contexte
     *                                           (messages précédents du même expéditeur).
     * @return list<Hit>
     */
    public function inspect(NormalizedText $text, array $context = []): array
    {
        $contextDigits = $context['digits'] ?? '';
        $spans = [];

        foreach ($this->clusters($text) as $cluster) {
            if ($this->isExcluded($text, $cluster)) {
                continue;
            }

            $valid = $this->isPhoneShape($cluster['digits'], $cluster['hadPlus']);

            // Numéro découpé : les chiffres des messages précédents
            // complètent ce fragment (« 90 12 » puis « 34 56 »).
            if (! $valid && $contextDigits !== '') {
                $combined = $contextDigits.$cluster['digits'];
                $valid = $this->isPhoneShape($combined, false)
                    || $this->isPhoneShape($combined, true);
            }

            if ($valid) {
                $spans[] = $text->toOriginalSpan($cluster['start'], $cluster['end']);
            }
        }

        if ($spans === []) {
            return [];
        }

        return [new Hit($this->name(), $this->label(), $this->weight(), $spans)];
    }

    /**
     * Chiffres « orphelins » en fin de texte : pour le numéro
     * découpé, on ne garde que les chiffres (pas les lettres
     * homoglyphes — un « l » final isolé serait trop ambigu).
     */
    public static function trailingDigits(NormalizedText $text): string
    {
        preg_match_all('/./us', $text->text, $matches, PREG_OFFSET_CAPTURE);
        $digits = '';

        for ($i = count($matches[0]) - 1; $i >= 0 && strlen($digits) < 15; $i--) {
            $char = $matches[0][$i][0];
            if (ctype_digit($char)) {
                $digits = $char.$digits;

                continue;
            }
            if (str_contains(self::SEPARATORS, $char)) {
                continue;
            }
            break;
        }

        return $digits;
    }

    /**
     * Forme de numéro reconnaissable : 8 chiffres locaux, formats
     * internationaux +228 / 00228, ou « + » suivi de 9 à 15 chiffres.
     */
    private function isPhoneShape(string $digits, bool $hadPlus): bool
    {
        $length = strlen($digits);
        if ($length === 8) {
            return true;
        }
        if (str_starts_with($digits, '228') && $length === 11) {
            return true;
        }
        if (str_starts_with($digits, '00228') && $length === 13) {
            return true;
        }

        return $hadPlus && $length >= 9 && $length <= 15;
    }

    /**
     * Extrait les clusters numériques du texte normalisé et calcule
     * leur flot de chiffres.
     *
     * @return list<array{start: int, end: int, digits: string, hadPlus: bool, pure: bool}>
     *                                                                                      offsets en octets du texte normalisé.
     */
    private function clusters(NormalizedText $text): array
    {
        preg_match_all('/./us', $text->text, $matches, PREG_OFFSET_CAPTURE);
        $tokens = $this->tokenize($matches[0]);

        $clusters = [];
        $current = [];
        $open = false;

        foreach ($tokens as $token) {
            $type = $token['type'];

            if ($type === 'other') {
                $this->seal($text, $current, $clusters);
                $current = [];
                $open = false;

                continue;
            }
            if ($type === 'sep') {
                // « + » peut ouvrir un cluster (« +228 … ») ; les
                // autres séparateurs ne prolongent qu'un cluster
                // déjà ouvert.
                if ($open || str_contains($token['text'], '+')) {
                    $current[] = $token;
                    $open = true;
                }

                continue;
            }
            if ($type === 'digit') {
                $current[] = $token;
                $open = true;

                continue;
            }

            // Mot : nombre écrit, homoglyphe ou liaison ; tout autre
            // mot ordinaire ferme le cluster.
            if (NumberWords::isNumberWord($token['text']) || $this->isHomoglyphWord($token['text'])) {
                $current[] = $token;
                $open = true;

                continue;
            }

            $this->seal($text, $current, $clusters);
            $current = [];
            $open = false;
        }
        $this->seal($text, $current, $clusters);

        return $clusters;
    }

    /**
     * Scelle le cluster courant : calcule son flot de chiffres et
     * sa plage, l'ajoute à la liste s'il produit des chiffres.
     *
     * @param  list<array{type: string, start: int, end: int, text: string}>  $items
     * @param  list<array{start: int, end: int, digits: string, hadPlus: bool, pure: bool}>  $clusters
     */
    private function seal(NormalizedText $text, array &$items, array &$clusters): void
    {
        // Retire les séparateurs et mots de liaison en queue. En
        // tête, seul un « + » peut ouvrir un cluster : on le garde
        // (il porte hadPlus et fait partie du span à masquer).
        while ($items !== [] && in_array(end($items)['type'], ['sep', 'soft'], true)) {
            array_pop($items);
        }

        if ($items === []) {
            return;
        }

        $digits = '';
        $hasWord = false;
        $count = count($items);
        $i = 0;

        while ($i < $count) {
            $item = $items[$i];
            if ($item['type'] === 'digit') {
                $digits .= $item['text'];
                $i++;

                continue;
            }
            if ($item['type'] === 'sep' || $item['type'] === 'soft') {
                $i++;

                continue;
            }

            // Mot homoglyphe : chaque lettre devient un chiffre.
            if ($this->isHomoglyphWord($item['text'])) {
                $hasWord = true;
                $digits .= $this->homoglyphDigits($item['text']);
                $i++;

                continue;
            }

            // Suite de mots-nombres (avec « et » éventuels) :
            // « neuf zéro un… », « trente-quatre », « soixante et onze ».
            $hasWord = true;
            $run = [];
            $pendingSeparator = '';
            $j = $i;
            while ($j < $count) {
                $next = $items[$j];
                if ($next['type'] === 'sep') {
                    $pendingSeparator = $next['text'];
                    $j++;

                    continue;
                }
                if ($next['type'] === 'soft') {
                    $j++;

                    continue;
                }
                if ($next['type'] === 'word' && NumberWords::isNumberWord($next['text'])) {
                    $run[] = [
                        'word' => $next['text'],
                        'joined' => str_contains($pendingSeparator, '-'),
                    ];
                    $pendingSeparator = '';
                    $j++;

                    continue;
                }
                break;
            }
            $digits .= NumberWords::parse($run);
            $i = $j;
        }

        if ($digits === '') {
            return;
        }

        // « + » significatif : dans les séparateurs de TÊTE du
        // cluster (« +228 … », « + 228 … »). Le token séparateur
        // peut être «  +  » (espace(s) + plus) : le début utile
        // du cluster est alors la position du « + » lui-même,
        // sinon la vérification « lettre collée » verrait
        // l'espace comme frontière et la lettre d'avant comme
        // collée au numéro.
        $hadPlus = false;
        $start = $items[0]['start'];
        foreach ($items as $item) {
            if ($item['type'] !== 'sep') {
                break;
            }
            $plusPos = strpos($item['text'], '+');
            if ($plusPos !== false) {
                $hadPlus = true;
                $start = $item['start'] + strlen(substr($item['text'], 0, $plusPos));
            }
        }
        if (! $hadPlus) {
            // Sans « + », le début est le premier token non
            // séparateur (ne devrait pas arriver : un cluster
            // sans « + » ouvre sur un chiffre ou un mot).
            foreach ($items as $item) {
                if ($item['type'] !== 'sep') {
                    $start = $item['start'];
                    break;
                }
            }
        }

        $clusters[] = [
            'start' => $start,
            'end' => $items[$count - 1]['end'],
            'digits' => $digits,
            'hadPlus' => $hadPlus,
            'pure' => ! $hasWord,
        ];
    }

    /**
     * @param  list<array{0: string, 1: int}>  $matches
     * @return list<array{type: string, start: int, end: int, text: string}>
     */
    private function tokenize(array $matches): array
    {
        $tokens = [];
        $i = 0;
        $count = count($matches);

        while ($i < $count) {
            [$char, $offset] = $matches[$i];

            if (ctype_digit($char)) {
                $j = $i;
                $buffer = '';
                while ($j < $count && ctype_digit($matches[$j][0])) {
                    $buffer .= $matches[$j][0];
                    $j++;
                }
                $tokens[] = [
                    'type' => 'digit',
                    'start' => $offset,
                    'end' => $matches[$j - 1][1] + strlen($matches[$j - 1][0]),
                    'text' => $buffer,
                ];
                $i = $j;

                continue;
            }

            if (str_contains(self::SEPARATORS, $char)) {
                $j = $i;
                $buffer = '';
                while ($j < $count && str_contains(self::SEPARATORS, $matches[$j][0])) {
                    $buffer .= $matches[$j][0];
                    $j++;
                }
                $tokens[] = [
                    'type' => 'sep',
                    'start' => $offset,
                    'end' => $matches[$j - 1][1] + strlen($matches[$j - 1][0]),
                    'text' => $buffer,
                ];
                $i = $j;

                continue;
            }

            if (preg_match('/\p{L}/u', $char) === 1) {
                $j = $i;
                $buffer = '';
                while ($j < $count && preg_match('/\p{L}/u', $matches[$j][0]) === 1) {
                    $buffer .= $matches[$j][0];
                    $j++;
                }
                $tokens[] = [
                    'type' => 'word',
                    'start' => $offset,
                    'end' => $matches[$j - 1][1] + strlen($matches[$j - 1][0]),
                    'text' => $buffer,
                ];
                $i = $j;

                continue;
            }

            $tokens[] = ['type' => 'other', 'start' => $offset, 'end' => $offset + strlen($char), 'text' => ''];
            $i++;
        }

        return $tokens;
    }

    /** Vrai si le mot ne contient QUE des lettres homoglypes. */
    private function isHomoglyphWord(string $word): bool
    {
        return preg_match('/^[oliz]+$/', $word) === 1;
    }

    /** Chiffres produits par un mot homoglyphe (« l2 » → « 12 »). */
    private function homoglyphDigits(string $word): string
    {
        $digits = '';
        foreach (str_split($word) as $char) {
            $digits .= self::HOMOGLYPHS[$char];
        }

        return $digits;
    }

    /**
     * Exclusions : dates, contextes de référence, montants,
     * voisinage de lettres collées.
     *
     * @param  array{start: int, end: int, digits: string, hadPlus: bool, pure: bool}  $cluster
     */
    private function isExcluded(NormalizedText $text, array $cluster): bool
    {
        $digits = $cluster['digits'];
        if ($digits === '') {
            return true;
        }

        // Date : « 12/12/2026 », « 12-12-26 », « 2026-12-10 » —
        // uniquement pour les clusters sans lettres (un « treize »
        // en toutes lettres ne peut pas être une date).
        if ($cluster['pure']) {
            $raw = substr($text->text, $cluster['start'], $cluster['end'] - $cluster['start']);
            if (preg_match('#^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$#', $raw) === 1
                || preg_match('#^\d{4}-\d{1,2}-\d{1,2}#', $raw) === 1) {
                return true;
            }
        }

        // Lettre collée au numéro (« BC12345678 ») : référence.
        if (preg_match('/\p{L}$/u', substr($text->text, 0, $cluster['start'])) === 1
            || preg_match('/^\p{L}/u', substr($text->text, $cluster['end'])) === 1) {
            return true;
        }

        // Contexte de référence (« numéro de suivi », « commande »,
        // « reçu », « code »…) qui l'emporte sur l'intention de
        // contact si le mot de référence est le plus proche.
        $before = substr($text->text, max(0, $cluster['start'] - 120), min($cluster['start'], 120));

        if (preg_match(self::REFERENCE_WORDS, $before) === 1) {
            $referencePosition = $this->lastMatchPosition(self::REFERENCE_WORDS, $before);
            $intentPosition = $this->lastMatchPosition(self::INTENT_WORDS, $before);
            if ($intentPosition === null || $referencePosition > $intentPosition) {
                return true;
            }
        }

        // Montant : unité monétaire dans le voisinage immédiat.
        $moneyContext = substr($text->text, max(0, $cluster['start'] - 25), $cluster['end'] - $cluster['start'] + 40);
        if (preg_match(self::MONEY_WORDS, $moneyContext) === 1) {
            return true;
        }

        return false;
    }

    /** Dernière position (octets) d'un motif dans le texte, ou null. */
    private function lastMatchPosition(string $pattern, string $text): ?int
    {
        if (preg_match_all($pattern, $text, $matches, PREG_OFFSET_CAPTURE) === false || $matches[0] === []) {
            return null;
        }
        $last = end($matches[0]);

        return $last[1];
    }
}
