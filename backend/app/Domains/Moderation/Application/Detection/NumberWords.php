<?php

namespace App\Domains\Moderation\Application\Detection;

/**
 * Analyse des nombres écrits en lettres (français et anglais) :
 * « neuf zéro un », « trente-quatre », « four-vingt-dix » → chiffres.
 *
 * Utilisé par PhoneNumberRule pour reconstituer les numéros
 * dictés (« neuf zéro un deux… »). Chaque nombre produit sa
 * représentation décimale, concaténée à la suite des autres :
 * « douze trente-quatre » → « 12 » + « 34 » = « 1234 ».
 */
final class NumberWords
{
    /** Unités et mots apparentés (0-9). 'six' est commun FR/EN. */
    private const UNITS = [
        'zero' => 0, 'un' => 1, 'une' => 1, 'deux' => 2, 'trois' => 3,
        'quatre' => 4, 'cinq' => 5, 'six' => 6, 'sept' => 7, 'huit' => 8,
        'neuf' => 9,
        'one' => 1, 'two' => 2, 'three' => 3, 'four' => 4, 'five' => 5,
        'seven' => 7, 'eight' => 8, 'nine' => 9,
    ];

    /** Dizaines et unités de 10 à 19. */
    private const TEENS = [
        'dix' => 10, 'onze' => 11, 'douze' => 12, 'treize' => 13,
        'quatorze' => 14, 'quinze' => 15, 'seize' => 16,
        'ten' => 10, 'eleven' => 11, 'twelve' => 12, 'thirteen' => 13,
        'fourteen' => 14, 'fifteen' => 15, 'sixteen' => 16,
        'seventeen' => 17, 'eighteen' => 18, 'nineteen' => 19,
    ];

    /** Dizaines exactes (20, 30… 90). */
    private const TENS = [
        'vingt' => 20, 'vingts' => 20, 'trente' => 30, 'quarante' => 40,
        'cinquante' => 50, 'soixante' => 60,
        'twenty' => 20, 'thirty' => 30, 'forty' => 40, 'fifty' => 50,
        'sixty' => 60, 'seventy' => 70, 'eighty' => 80, 'ninety' => 90,
    ];

    /** « cent » / « hundred » : base des centaines. */
    private const HUNDREDS = ['cent' => 100, 'hundred' => 100];

    /** Mots de liaison ignorés à l'intérieur d'une suite. */
    private const JOINERS = ['et' => true, 'and' => true];

    /** Vrai si le mot (normalisé) est un nombre ou une liaison. */
    public static function isNumberWord(string $word): bool
    {
        return isset(self::UNITS[$word]) || isset(self::TEENS[$word])
            || isset(self::TENS[$word]) || isset(self::HUNDREDS[$word])
            || isset(self::JOINERS[$word]);
    }

    /**
     * Convertit une suite de mots-nombres en chiffres.
     *
     * @param  list<array{word: string, joined: bool}>  $tokens
     *                                                           `joined` = relié au mot précédent par un trait d'union
     *                                                           (« trente-quatre » forment UN nombre, « douze trente »
     *                                                           deux nombres distincts).
     */
    public static function parse(array $tokens): string
    {
        // Les liaison (« et », « and ») sont transparentes.
        $tokens = array_values(array_filter(
            $tokens,
            fn (array $t) => ! isset(self::JOINERS[$t['word']]),
        ));
        if ($tokens === []) {
            return '';
        }

        // 1. Composition en nombres : un nombre = un mot suivi des
        //    mots reliés par trait d'union. On garde le nombre de
        //    parties : la fusion dizaine+unité de l'étape 2
        //    n'est valide que pour des nombres SIMPLES (« vingt
        //    cinq »), pas pour un composé (« quatre-vingt-dix »
        //    vaut déjà 90 et ne doit pas absorber le « douze »
        //    suivant dans une lecture de numéro).
        $numbers = [];
        $i = 0;
        $count = count($tokens);
        while ($i < $count) {
            $parts = [$tokens[$i]['word']];
            $j = $i + 1;
            while ($j < $count && $tokens[$j]['joined']) {
                $parts[] = $tokens[$j]['word'];
                $j++;
            }
            $value = self::compoundValue($parts);
            if ($value !== null) {
                $numbers[] = ['value' => $value, 'parts' => count($parts)];
            }
            $i = $j;
        }

        // 2. Collapses entre nombres simples séparés par une
        //    espace : « vingt cinq » → 25, « soixante onze » → 71,
        //    « trente quatre » → 34. Un nombre composé (plusieurs
        //    parties, ex. « quatre-vingt-dix ») n'absorbe jamais
        //    le nombre suivant.
        $out = [];
        $k = 0;
        $total = count($numbers);
        while ($k < $total) {
            $v = $numbers[$k]['value'];
            $simple = $numbers[$k]['parts'] === 1;
            if ($v === 4 && $simple && ($numbers[$k + 1]['value'] ?? null) === 20) {
                $v = 80;
                $k++;
            }
            $next = $numbers[$k + 1] ?? null;
            if ($simple
                && self::isRoundTen($v)
                && $next !== null
                && $next['parts'] === 1
                && $next['value'] >= 1
                && $next['value'] <= 19) {
                $v += $next['value'];
                $k++;
            }
            $out[] = $v;
            $k++;
        }

        return implode('', array_map(strval(...), $out));
    }

    /** Valeur d'un nombre composé par traits d'union, ou null. */
    private static function compoundValue(array $parts): ?int
    {
        // « quatre-vingt(s) » = 80 : base des nombres 80-99.
        if ($parts[0] === 'quatre' && in_array($parts[1] ?? '', ['vingt', 'vingts'], true)) {
            $rest = self::partValues(array_slice($parts, 2));

            return $rest === null ? null : 80 + array_sum($rest);
        }

        // Centaines : « cent vingt » = 120, « two hundred five » = 205.
        $hundredIndex = null;
        foreach ($parts as $index => $part) {
            if (isset(self::HUNDREDS[$part])) {
                $hundredIndex = $index;
                break;
            }
        }
        if ($hundredIndex !== null) {
            $values = self::partValues($parts);
            if ($values === null) {
                return null;
            }
            // Le multiplicateur est le nombre qui précède « cent »
            // (« deux cents »), 1 sinon.
            $multiplier = $hundredIndex > 0 ? ($values[$hundredIndex - 1] ?? 1) : 1;
            $sum = 0;
            foreach ($values as $index => $value) {
                if ($index === $hundredIndex || ($hundredIndex > 0 && $index === $hundredIndex - 1)) {
                    continue;
                }
                $sum += $value;
            }

            return $multiplier * 100 + $sum;
        }

        $values = self::partValues($parts);

        return $values === null ? null : array_sum($values);
    }

    /**
     * Valeurs unitaires des parties, ou null si une partie est
     * inconnue (ne devrait pas arriver : isNumberWord filtre).
     *
     * @param  list<string>  $parts
     * @return list<int>|null
     */
    private static function partValues(array $parts): ?array
    {
        $values = [];
        foreach ($parts as $part) {
            $value = self::UNITS[$part] ?? self::TEENS[$part] ?? self::TENS[$part] ?? self::HUNDREDS[$part] ?? null;
            if ($value === null) {
                return null;
            }
            $values[] = $value;
        }

        return $values;
    }

    /** Vrai si la valeur est une dizaine ronde (20, 30… 90). */
    private static function isRoundTen(int $value): bool
    {
        return $value >= 20 && $value <= 90 && $value % 10 === 0;
    }
}
