<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Valeurs initiales de `settings`, telles que définies dans le
 * dictionnaire de données.
 */
class SettingsSeeder extends Seeder
{
    public function run(): void
    {
        $settings = [
            'detection.max_hits' => [
                'value' => 3,
                'description' => 'Détections avant restriction',
            ],
            'detection.window_days' => [
                'value' => 7,
                'description' => 'Fenêtre de comptage des récidives',
            ],
            'detection.context_messages' => [
                'value' => 5,
                'description' => 'Messages de contexte pour le numéro découpé',
            ],
            'detection.context_window_minutes' => [
                'value' => 10,
                'description' => 'Fenêtre de temps des messages de contexte',
            ],
            'dispute.delay_hours' => [
                'value' => 72,
                'description' => 'Délai avant litige pour non-réception',
            ],
            'otp.ttl_minutes' => [
                'value' => 5,
                'description' => 'Durée de vie d\'un OTP',
            ],
            'delivery_code.max_attempts' => [
                'value' => 5,
                'description' => 'Essais du code de remise',
            ],
            'delivery_code.ttl_hours' => [
                'value' => 24,
                'description' => 'Durée de vie du code de remise en heures',
            ],
        ];

        foreach ($settings as $key => $setting) {
            DB::table('settings')->updateOrInsert(
                ['key' => $key],
                [
                    'value' => json_encode($setting['value']),
                    'description' => $setting['description'],
                    'updated_at' => now(),
                ],
            );
        }
    }
}
