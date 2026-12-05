<?php

use App\Models\User;
use Illuminate\Support\Facades\Hash;

/*
|--------------------------------------------------------------------------
| POST /api/v1/auth/login — flux OTP en deux temps
|--------------------------------------------------------------------------
|
| L'OTP est aléatoire : les tests fixent `otp_hash`/`otp_expires_at`
| directement en base pour vérifier le chemin de validation de façon
// déterministe. Le hash n'est jamais stocké ni renvoyé en clair.
*/

function userWithOtp(array $attributes = [], ?string $otp = '123456', bool $expired = false): User
{
    $user = User::factory()->create(array_merge([
        'password' => 'motdepasse123',
    ], $attributes));

    $user->forceFill([
        'otp_hash' => $otp === null ? null : Hash::make($otp),
        'otp_expires_at' => $expired ? now()->subMinute() : now()->addMinutes(5),
    ])->save();

    return $user;
}

it('renvoie otp_sent sans jeton quand lospt est absent', function () {
    $user = userWithOtp();

    $this->postJson('/api/v1/auth/login', [
        'email' => $user->email,
        'password' => 'motdepasse123',
    ])->assertOk()
        ->assertJson(['otp_sent' => true, 'expires_in' => 300])
        ->assertJsonMissingPath('token');
});

it('délivre un jeton Sanctum quand identifiants et OTP sont valides', function () {
    $user = userWithOtp();

    $response = $this->postJson('/api/v1/auth/login', [
        'email' => $user->email,
        'password' => 'motdepasse123',
        'otp' => '123456',
    ]);

    $response->assertOk()
        ->assertJsonPath('user.id', $user->id)
        ->assertJsonPath('user.role', 'client');

    expect($response->json('token'))->toBeString()->not->toBeEmpty();

    // L'OTP est consommé : un second essai avec le même code échoue.
    $this->postJson('/api/v1/auth/login', [
        'email' => $user->email,
        'password' => 'motdepasse123',
        'otp' => '123456',
    ])->assertUnauthorized();
});

it('refuse un mot de passe erroné avec le même message quun otp faux', function () {
    $user = userWithOtp();

    $badPassword = $this->postJson('/api/v1/auth/login', [
        'email' => $user->email,
        'password' => 'mauvaispass',
        'otp' => '123456',
    ]);
    $badOtp = $this->postJson('/api/v1/auth/login', [
        'email' => $user->email,
        'password' => 'motdepasse123',
        'otp' => '999999',
    ]);

    // Même statut et même message : pas d'oracle sur le compte.
    $badPassword->assertUnauthorized()->assertJsonPath('message', 'Identifiants invalides.');
    $badOtp->assertUnauthorized()->assertJsonPath('message', 'Identifiants invalides.');
});

it('refuse un OTP expiré', function () {
    $user = userWithOtp(otp: '123456', expired: true);

    $this->postJson('/api/v1/auth/login', [
        'email' => $user->email,
        'password' => 'motdepasse123',
        'otp' => '123456',
    ])->assertUnauthorized();
});

it('refuse un OTP faux', function () {
    $user = userWithOtp(otp: '123456');

    $this->postJson('/api/v1/auth/login', [
        'email' => $user->email,
        'password' => 'motdepasse123',
        'otp' => '654321',
    ])->assertUnauthorized();
});

it('refuse un compte inexistant sans révéler son absence', function () {
    $this->postJson('/api/v1/auth/login', [
        'email' => 'fantome@example.com',
        'password' => 'motdepasse123',
        'otp' => '123456',
    ])->assertUnauthorized()
        ->assertJsonPath('message', 'Identifiants invalides.');
});
