<?php

namespace App\Domains\Identity\Domain;

/**
 * Rôles applicatifs (dictionnaire de données, `users.role`).
 * Le back-office est réservé à `responsable` (et `admin` pour la
 * supervision technique).
 */
enum UserRole: string
{
    case Client = 'client';
    case Intervenant = 'intervenant';
    case Responsable = 'responsable';
    case Admin = 'admin';

    /** @return list<string> */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
