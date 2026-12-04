<?php

use App\Models\User;

/*
|--------------------------------------------------------------------------
| Limitation de débit sur POST /api/v1/auth/login (throttle:auth)
| 5 tentatives par minute et par IP + e-mail.
|--------------------------------------------------------------------------
*/

it('renvoie 429 au-delà de 5 tentatives de connexion', function () {
    $user = User::factory()->create(['password' => 'motdepasse123']);

    $payload = ['email' => $user->email, 'password' => 'motdepasse123'];

    // 5 premières tentatives : traitées (401 ou 200 selon l'OTP).
    for ($i = 0; $i < 5; $i++) {
        $this->postJson('/api/v1/auth/login', $payload)->assertOk();
    }

    $this->postJson('/api/v1/auth/login', $payload)->assertStatus(429);
});

it('ne bloque pas un autre e-mail depuis la même ip', function () {
    $userA = User::factory()->create(['password' => 'motdepasse123']);
    $userB = User::factory()->create(['password' => 'motdepasse123']);

    for ($i = 0; $i < 5; $i++) {
        $this->postJson('/api/v1/auth/login', [
            'email' => $userA->email,
            'password' => 'motdepasse123',
        ]);
    }
    $this->postJson('/api/v1/auth/login', [
        'email' => $userA->email,
        'password' => 'motdepasse123',
    ])->assertStatus(429);

    // Même IP, e-mail différent : toujours accepté.
    $this->postJson('/api/v1/auth/login', [
        'email' => $userB->email,
        'password' => 'motdepasse123',
    ])->assertOk();
});
