<?php

namespace App\Domains\Moderation\Application\Detection\Rules;

use App\Domains\Moderation\Application\Detection\Hit;
use App\Domains\Moderation\Application\Detection\NormalizedText;
use App\Domains\Moderation\Application\Detection\Rule;

/**
 * Réseaux sociaux et messageries : noms de plateformes et
 * identifiants « @pseudo ».
 *
 * Volontairement limité aux noms propres : « réseaux sociaux »
 * générique ou « je n'ai pas Instagram » ne déclenche rien —
 * c'est la proposition de contact qui est signalée, pas le mot.
 */
final class SocialNetworkRule implements Rule
{
    /**
     * Noms de plateformes et messageries (variantes courantes
     * incluses : « whats app », « watsapp », « tik tok »…).
     */
    private const NETWORKS = 'whats\s?app|watsapp|watsap|wassap|wasap|whatsup|telegram|facebook|insta(?:gram)?|snap(?:chat|\s?chat)?|tiktok|tik\s?tok|discord|wechat|messenger|botim|viber';

    public function name(): string
    {
        return 'social_network';
    }

    public function weight(): int
    {
        return 65;
    }

    public function label(): string
    {
        return 'réseau social ou messagerie';
    }

    /** @return list<Hit> */
    public function inspect(NormalizedText $text, array $context = []): array
    {
        $spans = [];

        // Noms de plateformes (limites de mot pour éviter « instable »…).
        $names = '/\b(?:'.self::NETWORKS.')\b/u';
        if (preg_match_all($names, $text->text, $matches, PREG_OFFSET_CAPTURE) !== false) {
            foreach ($matches[0] as [$match, $offset]) {
                $spans[] = $text->toOriginalSpan($offset, $offset + strlen($match));
            }
        }

        // Identifiants « @pseudo » — jamais dans une adresse
        // e-mail (le « @ » y est précédé d'un caractère de mot).
        $handles = '/(?<![\w@])@[a-z0-9_][a-z0-9_.]{0,30}/u';
        if (preg_match_all($handles, $text->text, $matches, PREG_OFFSET_CAPTURE) !== false) {
            foreach ($matches[0] as [$match, $offset]) {
                $spans[] = $text->toOriginalSpan($offset, $offset + strlen($match));
            }
        }

        if ($spans === []) {
            return [];
        }

        return [new Hit($this->name(), $this->label(), $this->weight(), $spans)];
    }
}
