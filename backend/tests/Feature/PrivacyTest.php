<?php

use App\Models\User;
use Illuminate\Support\Facades\Hash;

/*
|--------------------------------------------------------------------------
| Règle absolue : aucune ressource JSON ne renvoie l'e-mail ni le
// téléphone d'un AUTRE utilisateur (ni du sien, par construction :
// PublicUserResource n'expose que id, pseudo, rôle).
|--------------------------------------------------------------------------
*/

/**
 * Vérifie qu'aucune clé `email`/`phone` (à tout niveau) n'apparaît
 * dans la charge utile JSON.
 */
function assertNoContactFields(array $payload): void
{
    $found = [];
    $walk = function ($node, string $path) use (&$walk, &$found) {
        if (! is_array($node)) {
            return;
        }
        foreach ($node as $key => $value) {
            if (in_array($key, ['email', 'phone', 'email_verified_at'], true)) {
                $found[] = $path.'.'.$key;
            }
            $walk($value, $path.'.'.$key);
        }
    };
    $walk($payload, '');

    expect($found)->toBeEmpty('Champs de contact exposés : '.implode(', ', $found));
}

it('ne fuit ni e-mail ni téléphone à linscription', function () {
    $response = $this->postJson('/api/v1/auth/register', [
        'pseudo' => 'PriveClient',
        'email' => 'prive-secret@example.com',
        'phone' => '+22897777777',
        'password' => 'motdepasse123',
        'role' => 'client',
        'consent' => true,
    ])->assertCreated();

    assertNoContactFields($response->json());
});

it('ne fuit ni e-mail ni téléphone à la connexion', function () {
    $user = User::factory()->create([
        'email' => 'login-secret@example.com',
        'phone' => '+22896666666',
    ]);
    $user->forceFill([
        'otp_hash' => Hash::make('123456'),
        'otp_expires_at' => now()->addMinutes(5),
    ])->save();

    $response = $this->postJson('/api/v1/auth/login', [
        'email' => $user->email,
        'password' => 'password',
        'otp' => '123456',
    ])->assertOk();

    assertNoContactFields($response->json());
});

it('ne fuit ni e-mail ni téléphone dans la réponse de validation back-office', function () {
    $responsable = User::factory()->responsable()->create();
    $provider = User::factory()->intervenant()->create([
        'email' => 'provider-secret@example.com',
        'phone' => '+22895555555',
    ]);
    $provider->providerProfile()->create([
        'kind' => 'prestataire',
        'validation_status' => 'en_attente',
    ]);

    $response = $this->actingAs($responsable, 'sanctum')
        ->postJson("/api/v1/backoffice/providers/{$provider->id}/validate", [
            'approved' => true,
        ])
        ->assertOk();

    assertNoContactFields($response->json());
});
