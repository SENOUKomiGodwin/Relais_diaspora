<?php

use App\Domains\Identity\Domain\ProviderValidationStatus;
use App\Domains\Identity\Domain\UserStatus;
use App\Models\User;
use Illuminate\Support\Facades\Hash;

/*
|--------------------------------------------------------------------------
| POST /api/v1/auth/register
|--------------------------------------------------------------------------
*/

it('enregistre un client et renvoie uniquement les champs publics', function () {
    $response = $this->postJson('/api/v1/auth/register', [
        'pseudo' => 'NadiaClient',
        'email' => 'nadia@example.com',
        'phone' => '+22890000111',
        'password' => 'motdepasse123',
        'role' => 'client',
        'consent' => true,
    ]);

    $response->assertCreated()
        ->assertJsonPath('user.pseudo', 'nadiaclient')
        ->assertJsonPath('user.role', 'client');

    // Aucun champ privé dans la réponse.
    $response->assertJsonMissingPath('user.email');
    $response->assertJsonMissingPath('user.phone');

    $user = User::where('email', 'nadia@example.com')->sole();
    expect($user->status)->toBe(UserStatus::Actif)
        ->and($user->password)->not->toBe('motdepasse123')
        ->and(Hash::check('motdepasse123', $user->password))->toBeTrue()
        ->and($user->consent_at)->not->toBeNull()
        ->and($user->otp_hash)->not->toBeNull(); // OTP émis, jamais renvoyé
});

it('enregistre un intervenant en attente avec un profil provider', function () {
    $response = $this->postJson('/api/v1/auth/register', [
        'pseudo' => 'KossiPrep',
        'email' => 'kossi@example.com',
        'phone' => '+22890000222',
        'password' => 'motdepasse123',
        'role' => 'intervenant',
        'kind' => 'prestataire',
        'consent' => true,
    ]);

    $response->assertCreated()->assertJsonPath('user.role', 'intervenant');

    $user = User::where('email', 'kossi@example.com')->sole();
    expect($user->status)->toBe(UserStatus::EnAttente)
        ->and($user->providerProfile)->not->toBeNull()
        ->and($user->providerProfile->validation_status)
        ->toBe(ProviderValidationStatus::EnAttente);
});

it('refuse les rôles back-office à linscription', function (string $role) {
    $this->postJson('/api/v1/auth/register', [
        'pseudo' => 'Root'.$role,
        'email' => $role.'@example.com',
        'phone' => '+22890000333',
        'password' => 'motdepasse123',
        'role' => $role,
        'consent' => true,
    ])->assertUnprocessable()->assertJsonValidationErrors('role');
})->with(['responsable', 'admin']);

it('exige le consentement et un mot de passe long', function () {
    $this->postJson('/api/v1/auth/register', [
        'pseudo' => 'SansConsent',
        'email' => 'sans@example.com',
        'phone' => '+22890000444',
        'password' => 'court',
        'role' => 'client',
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['password', 'consent']);
});

it('refuse un e-mail déjà utilisé', function () {
    User::factory()->create(['email' => 'prise@example.com']);

    $this->postJson('/api/v1/auth/register', [
        'pseudo' => 'Doublon',
        'email' => 'prise@example.com',
        'phone' => '+22890000555',
        'password' => 'motdepasse123',
        'role' => 'client',
        'consent' => true,
    ])->assertUnprocessable()->assertJsonValidationErrors('email');
});

it('refuse un pseudo déjà pris quelle que soit la casse', function () {
    $this->postJson('/api/v1/auth/register', [
        'pseudo' => 'NadiaClient',
        'email' => 'nadia@example.com',
        'phone' => '+22890000111',
        'password' => 'motdepasse123',
        'role' => 'client',
        'consent' => true,
    ])->assertCreated();

    // Le pseudo est normalisé en minuscules avant validation :
    // 'NADIACLIENT' entre en collision avec 'nadiaclient'.
    $this->postJson('/api/v1/auth/register', [
        'pseudo' => 'NADIACLIENT',
        'email' => 'nadia2@example.com',
        'phone' => '+22890000666',
        'password' => 'motdepasse123',
        'role' => 'client',
        'consent' => true,
    ])->assertUnprocessable()->assertJsonValidationErrors('pseudo');
});
