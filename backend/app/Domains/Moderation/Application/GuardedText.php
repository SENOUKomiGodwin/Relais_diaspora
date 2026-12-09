<?php

namespace App\Domains\Moderation\Application;

/**
 * Résultat de l'inspection d'un texte par ContactGuard : le texte
 * à STOCKER (masqué si nécessaire), jamais l'original quand il a
 * été modifié.
 */
final class GuardedText
{
    /**
     * @param  list<string>  $labels  Libellés des règles déclenchées
     *                                (pour le champ `warnings` des réponses API).
     */
    public function __construct(
        public readonly string $text,
        public readonly bool $wasMasked,
        public readonly bool $blocked,
        public readonly array $labels,
    ) {}
}
