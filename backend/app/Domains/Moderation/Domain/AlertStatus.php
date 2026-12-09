<?php

namespace App\Domains\Moderation\Domain;

/** Cycle de vie d'une alerte (`alerts.status`, CHECK en base). */
enum AlertStatus: string
{
    case Ouverte = 'ouverte';
    case EnCours = 'en_cours';
    case Traitee = 'traitee';

    /** @return list<string> */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
