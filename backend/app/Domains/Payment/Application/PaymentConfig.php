<?php

namespace App\Domains\Payment\Application;

use Illuminate\Support\Facades\DB;

/**
 * Paramètres du domaine paiement, lus dans `settings` avec les
 * valeurs par défaut du cahier des charges (même convention que
 * DetectionConfig / DeliveryCodeConfig).
 */
final class PaymentConfig
{
    /**
     * Délai (heures) avant alerte responsable quand un paiement en
     * `attente_confirmation` n'est pas confirmé (`dispute.delay_hours`,
     * 72 h par défaut — aussi l'échéance `confirmation_deadline_at`).
     */
    public static function disputeDelayHours(): int
    {
        return self::intSetting('dispute.delay_hours', 72);
    }

    /** Durée de vie d'un OTP de paiement en minutes (`otp.ttl_minutes`, 5 par défaut). */
    public static function otpTtlMinutes(): int
    {
        return self::intSetting('otp.ttl_minutes', 5);
    }

    private static function intSetting(string $key, int $default): int
    {
        $value = DB::table('settings')->where('key', $key)->value('value');

        // Colonne JSONB : la valeur peut revenir typée ou en chaîne.
        $decoded = is_string($value) ? json_decode($value, true) : $value;

        return is_numeric($decoded) ? (int) $decoded : $default;
    }
}
