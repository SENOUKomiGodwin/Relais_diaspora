<?php

namespace App\Domains\Moderation\Application\Detection;

use App\Domains\Moderation\Domain\DetectionDecision;

/**
 * Résultat de l'inspection d'un texte : score 0-100, décision,
 * texte à stocker (déjà masqué si nécessaire) et les règles
 * déclenchées — JAMAIS le texte original.
 */
final class DetectionResult
{
    /**
     * @param  list<string>  $rules  Noms des règles déclenchées.
     * @param  list<Hit>  $hits
     */
    public function __construct(
        public readonly int $score,
        public readonly DetectionDecision $decision,
        public readonly string $maskedText,
        public readonly array $rules,
        public readonly array $hits,
    ) {}
}
