<?php

namespace App\Domains\Moderation\Application\Detection\Rules;

use App\Domains\Moderation\Application\Detection\Hit;
use App\Domains\Moderation\Application\Detection\NormalizedText;
use App\Domains\Moderation\Application\Detection\Rule;

/**
 * Adresses e-mail, y compris obfusquées : « arobase », « (at) »,
 * « [dot] », « point », « arrobase ».
 *
 * Trois motifs sur le texte normalisé :
 * - adresse standard `local@domaine.tld` ;
 * - partie locale + séparateur « at » + domaine écrit avec des
 *   séparateurs (« koffi (at) gmail [dot] com ») ;
 * - fournisseur connu suivi d'un domaine épelé
 *   (« gmail point com »), même sans partie locale.
 */
final class EmailRule implements Rule
{
    /** Fournisseurs de messagerie courants (domaine épelé seul). */
    private const PROVIDERS = 'gmail|yahoo|hotmail|outlook|icloud|proton|gmx|yandex|aol|live|mail|voila|wp|ymail|rocketmail|hotmail|msn';

    /** Motifs de domaine : point, dot, [dot], (dot), virgule. */
    private const DOMAIN_SEP = '(?:\.| point | dot |\[dot\]|\(dot\)|,)';

    /** TLD usuels, en toutes lettres. */
    private const TLDS = 'com|fr|net|org|io|co|me|info|biz|tv|dev|app|link|site|online|store|xyz|pro|mobi|gg|tg|be|us|uk|de|es|it|ma|bj|bf|ci|sn|cm|ga|cg|cd|edu|gouv';

    public function name(): string
    {
        return 'email';
    }

    public function weight(): int
    {
        return 70;
    }

    public function label(): string
    {
        return 'adresse e-mail';
    }

    /** @return list<Hit> */
    public function inspect(NormalizedText $text, array $context = []): array
    {
        $spans = [];

        foreach ($this->patterns() as $pattern) {
            if (preg_match_all($pattern, $text->text, $matches, PREG_OFFSET_CAPTURE) === false) {
                continue;
            }
            foreach ($matches[0] as [$match, $offset]) {
                $spans[] = $text->toOriginalSpan($offset, $offset + strlen($match));
            }
        }

        if ($spans === []) {
            return [];
        }

        return [new Hit($this->name(), $this->label(), $this->weight(), $spans)];
    }

    /** @return list<string> */
    private function patterns(): array
    {
        $sep = self::DOMAIN_SEP;
        $tlds = self::TLDS;
        $providers = self::PROVIDERS;

        return [
            // Adresse standard : local@domaine.tld (TLD en lettres).
            '/(?<![\w.+-])[\w.+-]{2,}@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,24}(?![\w-])/u',

            // Partie locale + « at » + domaine épelé ou pointé :
            // « koffi (at) gmail [dot] com », « akouvi arobase yahoo.fr ».
            '/(?<![\w.+-])[\w.+-]{2,}\s*(?:\(at\)|\[at\]|\{at\}|<at>| arobase | arrobase | arobasse )\s*[\w-]+(?:\s*'.$sep.'\s*[\w-]+)+(?:\s*'.$sep.'\s*('.$tlds.'))?/u',

            // Fournisseur connu + domaine épelé, sans partie locale :
            // « gmail point com », « mon pseudo suivi de yahoo [dot] fr ».
            '/\b(?:'.$providers.')\s*'.$sep.'\s*(?:'.$tlds.')\b/u',
        ];
    }
}
