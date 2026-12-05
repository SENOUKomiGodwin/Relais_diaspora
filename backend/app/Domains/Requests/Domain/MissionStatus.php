<?php

namespace App\Domains\Requests\Domain;

/**
 * Cycle de vie d'une mission (`missions.status` et `mission_steps.status`).
 * Identique à l'énumération `mission_status` du dictionnaire de données.
 */
enum MissionStatus: string
{
    case Publiee = 'publiee';
    case Attribuee = 'attribuee';
    case EnCours = 'en_cours';
    case PreuveDeposee = 'preuve_deposee';
    case EnRoute = 'en_route';
    case Livree = 'livree';
    case Confirmee = 'confirmee';
    case Annulee = 'annulee';

    /** @return list<string> */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
