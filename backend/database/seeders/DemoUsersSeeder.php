<?php

namespace Database\Seeders;

use App\Domains\Identity\Domain\ProviderKind;
use App\Domains\Identity\Domain\ProviderValidationStatus;
use App\Domains\Identity\Domain\UserRole;
use App\Domains\Identity\Domain\UserStatus;
use App\Models\ProviderProfile;
use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * Comptes de démonstration (données 100 % fictives).
 * Mot de passe commun, documenté dans le README : « RelaisDemo!2026 ».
 *
 * Idempotent : `firstOrCreate` par e-mail — un second passage (redémarrage
 * du conteneur avec AUTO_SEED_DEMO) ne duplique rien et n'écrase pas les
 * décisions prises depuis (validation, suspension…).
 */
class DemoUsersSeeder extends Seeder
{
    public const DEMO_PASSWORD = 'RelaisDemo!2026';

    public function run(): void
    {
        $this->demoUser('client@demo.relais', [
            'pseudo' => 'ClientDemo',
            'phone' => '+22890000001',
            'role' => UserRole::Client->value,
            'status' => UserStatus::Actif->value,
        ]);

        $pendingProvider = $this->demoUser('prestataire@demo.relais', [
            'pseudo' => 'PrestataireDemo',
            'phone' => '+22890000002',
            'role' => UserRole::Intervenant->value,
            'status' => UserStatus::EnAttente->value,
        ]);
        $this->providerProfile($pendingProvider, [
            'kind' => ProviderKind::Prestataire->value,
            'validation_status' => ProviderValidationStatus::EnAttente->value,
        ]);

        $responsable = $this->demoUser('responsable@demo.relais', [
            'pseudo' => 'ResponsableDemo',
            'phone' => '+22890000003',
            'role' => UserRole::Responsable->value,
            'status' => UserStatus::Actif->value,
        ]);

        $this->demoUser('admin@demo.relais', [
            'pseudo' => 'AdminDemo',
            'phone' => '+22890000004',
            'role' => UserRole::Admin->value,
            'status' => UserStatus::Actif->value,
        ]);

        $validatedProvider = $this->demoUser('livreur@demo.relais', [
            'pseudo' => 'LivreurDemo',
            'phone' => '+22890000005',
            'role' => UserRole::Intervenant->value,
            'status' => UserStatus::Actif->value,
        ]);
        $profile = $this->providerProfile($validatedProvider, [
            'kind' => ProviderKind::Livreur->value,
            'validation_status' => ProviderValidationStatus::Valide->value,
            'validated_by' => $responsable->id,
            'validated_at' => now(),
        ]);

        // `validated_by` pointe vers le responsable : renseigner après
        // création si le profil existait déjà sans validateur.
        if ($profile->validated_by === null) {
            $profile->forceFill([
                'validated_by' => $responsable->id,
                'validated_at' => $profile->validated_at ?? now(),
            ])->save();
        }
    }

    /**
     * Crée le compte démo s'il n'existe pas (recherche par e-mail).
     *
     * @param  array{pseudo: string, phone: string, role: string, status: string}  $attributes
     */
    private function demoUser(string $email, array $attributes): User
    {
        return User::firstOrCreate(
            ['email' => $email],
            $attributes + [
                'password' => self::DEMO_PASSWORD,
                'consent_at' => now(),
            ],
        );
    }

    /**
     * Crée le profil intervenant s'il n'existe pas. Un profil existant
     * (décision déjà prise en back-office) n'est pas modifié.
     *
     * @param  array<string, mixed>  $attributes
     */
    private function providerProfile(User $user, array $attributes): ProviderProfile
    {
        $profile = $user->providerProfile;

        if ($profile === null) {
            $profile = $user->providerProfile()->create($attributes);
        }

        return $profile;
    }
}
