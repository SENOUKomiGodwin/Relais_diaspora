<?php

namespace App\Domains\Requests\Domain;

/** Les quatre types de demande (dictionnaire de données, `requests.type`). */
enum RequestType: string
{
    case Course = 'course';
    case Service = 'service';
    case Maison = 'maison';
    case Construction = 'construction';

    /** @return list<string> */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
