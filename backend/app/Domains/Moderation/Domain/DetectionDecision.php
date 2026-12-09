<?php

namespace App\Domains\Moderation\Domain;

/**
 * Décision du moteur de détection pour un texte inspecté
 * (`detections.decision`, CHECK en base : pass / mask / block).
 */
enum DetectionDecision: string
{
    /** Aucun contact détecté : le texte est stocké tel quel. */
    case Pass = 'pass';

    /** Contact détecté : le texte est stocké MASQUÉ + avertissement. */
    case Mask = 'mask';

    /** Contact manifeste : la requête est rejetée en 422. */
    case Block = 'block';
}
