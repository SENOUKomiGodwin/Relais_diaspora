<?php

namespace App\Domains\Moderation\Application\Detection;

/**
 * Une règle déclenchée : nom stable (stocké dans
 * `detections.rules`), poids pour le score, libellé d'affichage
 * et plages `[début, fin)` en OCTETS de l'original à masquer.
 */
final class Hit
{
    /**
     * @param  list<array{0: int, 1: int}>  $spans
     */
    public function __construct(
        public readonly string $rule,
        public readonly string $label,
        public readonly int $weight,
        public readonly array $spans,
    ) {}
}
