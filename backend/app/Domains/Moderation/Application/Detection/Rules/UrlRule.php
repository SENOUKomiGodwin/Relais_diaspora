<?php

namespace App\Domains\Moderation\Application\Detection\Rules;

use App\Domains\Moderation\Application\Detection\Hit;
use App\Domains\Moderation\Application\Detection\NormalizedText;
use App\Domains\Moderation\Application\Detection\Rule;

/**
 * Liens et noms de domaine : URL complètes, « www.… », domaines
 * « nom.tld » et domaines épelés (« mon-site point com »).
 *
 * Le domaine « relai sdiaspora.com » ou toute mention de site
 * est masquée : dans ce produit, tout lien sortant est un
 * contournement potentiel (T07).
 */
final class UrlRule implements Rule
{
    /** TLD reconnus (inclut .tg pour les domaines togolais). */
    private const TLDS = 'com|fr|net|org|io|co|me|info|biz|tv|dev|app|link|site|online|store|xyz|pro|mobi|gg|tg|be|us|uk|de|es|it|ma|bj|bf|ci|sn|cm|ga|cg|cd|edu|gouv';

    /**
     * Mots français qui précèdent légitimement « point » sans
     * former un domaine (« ce point précis », « à ce point »…).
     */
    private const POINT_STOPWORDS = 'ce|cet|cette|le|la|les|de|du|des|un|une|mon|ton|son|mes|tes|ses|notre|votre|leur|en|au|aux|ceci|cela|jusqu|quand|point|sur|dans|par|pour|avec|sans|sous|vers|chez|entre|malgre|selon|voici|voila|alors|ainsi|aussi|encore|toujours|jamais|parfois|souvent|rarement';

    public function name(): string
    {
        return 'url';
    }

    public function weight(): int
    {
        return 40;
    }

    public function label(): string
    {
        return 'lien ou nom de domaine';
    }

    /** @return list<Hit> */
    public function inspect(NormalizedText $text, array $context = []): array
    {
        $spans = [];
        $tlds = self::TLDS;

        $patterns = [
            // URL complètes.
            '/(?<![\w@])(?:https?:\/\/|www\.)[^\s<>"\']+/u',
            // Domaine « nom.tld » (nom en lettres/chiffres/tirets).
            '/\b[a-z0-9][a-z0-9-]*\.('.$tlds.')\b/u',
        ];

        foreach ($patterns as $pattern) {
            if (preg_match_all($pattern, $text->text, $matches, PREG_OFFSET_CAPTURE) === false) {
                continue;
            }
            foreach ($matches[0] as [$match, $offset]) {
                $spans[] = $text->toOriginalSpan($offset, $offset + strlen($match));
            }
        }

        // Domaine épelé : « mot point com », « site [dot] fr » —
        // le mot avant « point » ne doit pas être un mot-outil
        // français (« ce point », « le point »…).
        $spelled = '/(?<![\w])([a-z0-9][a-z0-9-]{1,30})\s+(?:point|dot|\[dot\]|\(dot\))\s+('.$tlds.')\b/u';
        if (preg_match_all($spelled, $text->text, $matches, PREG_OFFSET_CAPTURE | PREG_SET_ORDER) !== false) {
            foreach ($matches as $set) {
                $word = $set[1][0];
                if (in_array($word, explode('|', self::POINT_STOPWORDS), true)) {
                    continue;
                }
                // La correspondance entière inclut le TLD final.
                $full = $set[0];
                $spans[] = $text->toOriginalSpan($full[1], $full[1] + strlen($full[0]));
            }
        }

        if ($spans === []) {
            return [];
        }

        return [new Hit($this->name(), $this->label(), $this->weight(), $spans)];
    }
}
