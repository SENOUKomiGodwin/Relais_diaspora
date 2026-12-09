<?php

namespace App\Domains\Moderation\Application\Detection\Rules;

use App\Domains\Moderation\Application\Detection\Hit;
use App\Domains\Moderation\Application\Detection\NormalizedText;
use App\Domains\Moderation\Application\Detection\Rule;

/**
 * Demandes de contact du responsable ou de la plateforme
 * (menace T07) : « numéro du responsable », « manager's contact »,
 * « admin's phone number », « customer support »…
 *
 * Le texte normalisé est sans accents : les motifs sont écrits en
 * minuscules non accentuées, ce qui couvre « numéro » → « numero ».
 */
final class ManagerContactRule implements Rule
{
    public function name(): string
    {
        return 'manager_contact';
    }

    public function weight(): int
    {
        return 80;
    }

    public function label(): string
    {
        return 'demande de contact du responsable';
    }

    /** @return list<Hit> */
    public function inspect(NormalizedText $text, array $context = []): array
    {
        $roles = 'responsable|moderateur|moderatrice|admin|administrateur|gerant|proprietaire|service client|support|equipe|modérateur|technicien|livreur|coursier|chauffeur|agent|employe|prestataire|artisan|client';
        $rolesEn = 'manager|admin|moderator|support|owner|staff|team|customer support|platform';

        $patterns = [
            // FR : « numéro/contact/téléphone/e-mail du responsable ».
            '/\b(?:numero|contact|telephone|tel|e-?mail|mail|whatsapp|sms|signal)\s+(?:du|de\s+la|de)\s+(?:'.$roles.')\b/u',
            // FR : « joindre/parler à/contacter le responsable ».
            '/\b(?:joindre|parler\s+a|contacter|demander\s+le\s+contact\s+de)\s+(?:le\s+|la\s+|un\s+|une\s+|l[\x{27}\x{2019}])?(?:'.$roles.')\b/u',
            // FR : « numéro/contact de la plateforme/l'appli ».
            '/\b(?:numero|contact|telephone|tel|e-?mail|mail)\s+(?:du|de\s+la|de)\s+(?:plateforme|appli|application|site|service)\b/u',
            // EN : « manager's contact », « admin's phone number ».
            '/\b(?:'.$rolesEn.')[\x{27}\x{2019}]?s?\s+(?:contact|number|phone|email|mail|details|info|whatsapp|phone number)\b/u',
            // EN : « contact the manager », « reach the admin ».
            '/\b(?:contact|reach|message|write\s+to)\s+(?:the\s+|your\s+)?(?:'.$rolesEn.')\b/u',
            // EN : « customer support number », « platform contact ».
            '/\b(?:customer\s+support|technical\s+support|platform)\s+(?:number|contact|phone|email|details|team)\b/u',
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
