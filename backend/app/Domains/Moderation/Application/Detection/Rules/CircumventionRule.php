<?php

namespace App\Domains\Moderation\Application\Detection\Rules;

use App\Domains\Moderation\Application\Detection\Hit;
use App\Domains\Moderation\Application\Detection\NormalizedText;
use App\Domains\Moderation\Application\Detection\Rule;

/**
 * Tentatives de contournement de la plateforme (menaces T02/T07) :
 * « hors de l'appli », « payez-moi directement », « en cash »,
 * « entre nous », « on s['’]arrange », « contact différé »…
 *
 * Volontairement centré sur les PHRASES d'intention : « la
 * plateforme », « l'application » ou « paiement » seuls ne
 * déclenchent rien (des usages légitimes en parlent couramment).
 */
final class CircumventionRule implements Rule
{
    public function name(): string
    {
        return 'circumvention';
    }

    public function weight(): int
    {
        return 65;
    }

    public function label(): string
    {
        return 'contournement de la plateforme';
    }

    /** @return list<Hit> */
    public function inspect(NormalizedText $text, array $context = []): array
    {
        $patterns = [
            // FR : sortir du cadre de l'application.
            '/\bhors\s+(?:de\s+l[\x{27}\x{2019}]|de\s+la\s+|de\s+)?(?:appli|application|plateforme)\b/u',
            '/\ben\s+dehors\s+de\s+l[\x{27}\x{2019}](?:appli|application|plateforme)/u',
            '/\b(?:au|en|de)\s+dehors\b[^.]{0,30}\b(?:appli|application|plateforme)/u',
            '/\bsans\s+passer\s+par\s+la\s+plateforme/u',
            '/\bpas\s+besoin\s+de\s+la\s+plateforme/u',
            '/\bsans\s+utiliser\s+la\s+plateforme/u',
            '/\bcontourner\s+la\s+plateforme/u',
            // FR : paiement direct / espèces.
            '/\bpayez?-moi\s+directement/u',
            '/\bpayer?\s+moi\s+directement/u',
            '/\bme\s+(?:pay\w*|verser\w*|rembourser\w*)\s+directement/u',
            '/\bpaiement\s+direct/u',
            '/\bvirement\s+direct/u',
            '/\ben\s+especes\b/u',
            '/\bcash\b/u',
            // FR : arrangement entre particuliers.
            '/\bentre\s+nous\b/u',
            '/\bon\s+s[\x{27}\x{2019}]arrange/u',
            '/\bs[\x{27}\x{2019}]arranger\s+entre\s+nous/u',
            '/\bte\s+donne\w*\s+mon\s+(?:numero|contact|telephone|tel|coordonnees|mail|email|whatsapp)/u',
            '/\b(?:donne\w*|passer\w*|laisser\w*|envoyer\w*)\s+(?:mon|notre)\s+(?:numero|contact|telephone|coordonnees)\b/u',
            '/\bdonne\w*\s+(?:moi\s+)?ton\s+(?:numero|contact|telephone|coordonnees)/u',
            '/\bechanger\s+(?:nos|vos)\s+(?:coordonnees|contacts|numeros)/u',
            '/\bmon\s+(?:numero|tel|telephone)\s+(?:perso|personnel|prive)\b/u',
            '/\bcontacter?\s+directement/u',
            // Contact différé : donner ses coordonnées « plus tard ».
            '/\b(?:plus\s+tard|apres|a\s+la\s+fin|quand\s+c[\x{27}\x{2019}]est\s+fini)[^.]{0,40}(?:numero|contact|telephone|coordonnees)/u',
            '/\b(?:numero|contact|telephone|coordonnees)[^.]{0,40}(?:plus\s+tard|apres|a\s+la\s+fin|quand\s+c[\x{27}\x{2019}]est\s+fini)/u',
            // EN : sortir de l'application.
            '/\boutside\s+(?:of\s+)?the\s+(?:app|application|platform)/u',
            '/\boff\s+(?:the\s+)?(?:app|application|platform)\b/u',
            '/\boff-platform\b/u',
            '/\bnot\s+through\s+the\s+(?:app|platform|application)/u',
            '/\bbypass\s+the\s+(?:app|platform|application)/u',
            // EN : paiement direct / entre nous.
            '/\bpay\s+me\s+(?:directly|in\s+cash|cash|direct)/u',
            '/\bdirect\s+payment/u',
            '/\bbetween\s+us\b/u',
            '/\bgive\s+me\s+your\s+(?:number|contact|phone|email)/u',
            '/\b(?:give|send|share)\s+(?:you\s+)?my\s+(?:number|contact|phone|email)\b/u',
            '/\blet[\x{27}\x{2019}]?s\s+(?:move|take|continue|talk|go)\b[^.]{0,30}\b(?:offline|outside|off)\b/u',
            '/\bcontact\s+me\s+(?:directly|personally|outside|off)/u',
            '/\bpersonal(?:ly)?\s+(?:number|contact|phone)\b/u',
        ];

        $spans = [];
        foreach ($patterns as $pattern) {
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
}
