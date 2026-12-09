<?php

namespace App\Domains\Moderation\Application;

use Illuminate\Support\Facades\DB;

/**
 * Paramètres du moteur de détection, lus dans `settings` avec les
 * valeurs par défaut du cahier des charges quand la clé est absente
 * (même convention que DeliveryCodeConfig).
 */
final class DetectionConfig
{
    /** Détections avant restriction temporaire (3 par défaut). */
    public static function maxHits(): int
    {
        return self::intSetting('detection.max_hits', 3);
    }

    /** Fenêtre de comptage des récidives en jours (7 par défaut). */
    public static function windowDays(): int
    {
        return self::intSetting('detection.window_days', 7);
    }

    /** Nombre de messages précédents examinés pour le numéro découpé. */
    public static function contextMessages(): int
    {
        return self::intSetting('detection.context_messages', 5);
    }

    /** Fenêtre de temps des messages de contexte, en minutes. */
    public static function contextWindowMinutes(): int
    {
        return self::intSetting('detection.context_window_minutes', 10);
    }

    private static function intSetting(string $key, int $default): int
    {
        $value = DB::table('settings')->where('key', $key)->value('value');

        // Colonne JSONB : la valeur peut revenir typée ou en chaîne.
        $decoded = is_string($value) ? json_decode($value, true) : $value;

        return is_numeric($decoded) ? (int) $decoded : $default;
    }
}
