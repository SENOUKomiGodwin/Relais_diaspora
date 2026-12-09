<?php

namespace App\Domains\Moderation\Application\Detection;

/**
 * Règle de détection : reçoit le texte NORMALISÉ et retourne les
 * occurrences détectées. Les plages des `Hit` sont converties en
 * offsets de l'original par `NormalizedText::toOriginalSpan`.
 */
interface Rule
{
    /** Nom stable stocké dans `detections.rules` et `alerts`. */
    public function name(): string;

    /** Poids de la règle pour le score (0-100). */
    public function weight(): int;

    /** Libellé affiché dans les warnings et les alertes. */
    public function label(): string;

    /**
     * @param  array<string, mixed>  $context  Contexte optionnel
     *                                         (ex. `digits` pour le numéro découpé).
     * @return list<Hit>
     */
    public function inspect(NormalizedText $text, array $context = []): array;
}
