<?php

namespace App\Domains\Requests\Application;

use Illuminate\Support\Facades\DB;

/**
 * Paramètres du code de remise, lus dans `settings` (table
 * transverse du dictionnaire de données) avec les valeurs par
 * défaut du cahier des charges quand la clé est absente.
 */
final class DeliveryCodeConfig
{
    /** Durée de vie du code en heures (24 h par défaut). */
    public static function ttlHours(): int
    {
        return self::intSetting('delivery_code.ttl_hours', 24);
    }

    /** Nombre maximal de tentatives de validation (5 par défaut). */
    public static function maxAttempts(): int
    {
        return self::intSetting('delivery_code.max_attempts', 5);
    }

    private static function intSetting(string $key, int $default): int
    {
        $value = DB::table('settings')->where('key', $key)->value('value');

        // Colonne JSONB : la valeur peut revenir typée ou en chaîne.
        $decoded = is_string($value) ? json_decode($value, true) : $value;

        return is_numeric($decoded) ? (int) $decoded : $default;
    }
}
