<?php

namespace App\Domains\Identity\Application;

use App\Domains\Identity\Domain\ProviderKind;
use App\Domains\Identity\Domain\ProviderValidationStatus;
use App\Domains\Identity\Domain\UserRole;
use App\Domains\Identity\Domain\UserStatus;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Cas d'usage : création de compte.
 *
 * - Le mot de passe est haché par le cast `hashed` du modèle.
 * - Le consentement (loi 2019-014) est tracé dans `consent_at`.
 * - Un client est actif immédiatement ; un intervenant reste
 *   `en_attente` et reçoit un `provider_profiles` en attente de
 *   validation par un responsable.
 */
class RegisterUser
{
    /**
     * @param  array{pseudo: string, email: string, phone: string,
     *               password: string, role: string, kind?: string}  $data
     */
    public function handle(array $data): User
    {
        return DB::transaction(function () use ($data) {
            $isProvider = $data['role'] === UserRole::Intervenant->value;

            $user = User::create([
                'pseudo' => $data['pseudo'],
                'email' => $data['email'],
                'phone' => $data['phone'],
                'password' => $data['password'],
                'role' => $data['role'],
                'status' => $isProvider ? UserStatus::EnAttente : UserStatus::Actif,
                'consent_at' => now(),
            ]);

            if ($isProvider) {
                $user->providerProfile()->create([
                    'kind' => $data['kind'] ?? ProviderKind::Prestataire->value,
                    'validation_status' => ProviderValidationStatus::EnAttente->value,
                ]);
            }

            return $user;
        });
    }
}
