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

    /** Rôles du back-office (accès transversal aux objets). */
    public function isBackoffice(): bool
    {
        return in_array($this, [self::Responsable, self::Admin], true);
    }

    /** @return list<string> */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
