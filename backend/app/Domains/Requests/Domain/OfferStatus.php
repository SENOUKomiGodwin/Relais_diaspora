<?php

namespace App\Domains\Requests\Domain;

/** Cycle de vie d'une offre (`offers.status`). */
enum OfferStatus: string
{
    case EnAttente = 'en_attente';
    case Acceptee = 'acceptee';
    case Refusee = 'refusee';
    case Retiree = 'retiree';

    /** @return list<string> */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
