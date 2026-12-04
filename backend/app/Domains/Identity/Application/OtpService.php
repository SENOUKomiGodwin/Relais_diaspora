<?php

namespace App\Domains\Identity\Application;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;

/**
 * OTP simulé de connexion.
 *
 * Le code à 6 chiffres est généré côté serveur, stocké sous forme de
 * hash (jamais en clair) avec une expiration lue dans `settings`
 * (`otp.ttl_minutes`). L'API ne le renvoie jamais : en environnement
 * `local` (et `testing`, pour les tests Pest) il est écrit dans les
 * logs. Aucun SMS réel n'est envoyé.
 */
class OtpService
{
    /** Génère un OTP, le stocke haché et le journalise en local. */
    public function issue(User $user): void
    {
        // Code aléatoire à 6 chiffres, complété par des zéros à gauche.
        $code = str_pad((string) random_int(0, 999_999), 6, '0', STR_PAD_LEFT);

        $user->forceFill([
            'otp_hash' => Hash::make($code),
            'otp_expires_at' => now()->addMinutes($this->ttlMinutes()),
        ])->save();

        if (app()->environment(['local', 'testing'])) {
            Log::info("OTP de connexion pour l'utilisateur {$user->id} : {$code}");
        }
    }

    /**
     * Vérifie un OTP. En cas de succès, l'OTP est consommé
     * (usage unique) : les colonnes sont remises à NULL.
     */
    public function verify(User $user, string $code): bool
    {
        $expired = $user->otp_expires_at === null || $user->otp_expires_at->isPast();

        if ($user->otp_hash === null || $expired || ! Hash::check($code, $user->otp_hash)) {
            return false;
        }

        $user->forceFill([
            'otp_hash' => null,
            'otp_expires_at' => null,
        ])->save();

        return true;
    }

    /** Durée de vie de l'OTP en minutes, paramétrable dans `settings`. */
    public function ttlMinutes(): int
    {
        $value = DB::table('settings')->where('key', 'otp.ttl_minutes')->value('value');

        // La colonne est JSONB : la valeur peut revenir typée ou en chaîne.
        return (int) ($value ?? 5);
    }
}
