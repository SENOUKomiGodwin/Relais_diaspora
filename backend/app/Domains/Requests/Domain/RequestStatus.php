<?php

namespace App\Domains\Requests\Domain;

/** Cycle de vie d'une demande (`requests.status`). */
enum RequestStatus: string
{
    case Publiee = 'publiee';
    case Attribuee = 'attribuee';
    case Cloturee = 'cloturee';
    case Annulee = 'annulee';

    /** @return list<string> */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
