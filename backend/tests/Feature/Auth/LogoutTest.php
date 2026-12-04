<?php

use App\Models\User;

/*
|--------------------------------------------------------------------------
| POST /api/v1/auth/logout
|--------------------------------------------------------------------------
*/

it('révoque le jeton courant', function () {
    $user = User::factory()->create();
    $token = $user->createToken('api')->plainTextToken;

    $this->withToken($token)
        ->postJson('/api/v1/auth/logout')
        ->assertOk()
        ->assertJsonPath('message', 'Déconnecté.');

    // Le jeton ne fonctionne plus. On oublie les guards mémoïsés par le
    // gestionnaire d'auth entre les deux requêtes du même test.
    auth()->forgetGuards();

    $this->withToken($token)
        ->postJson('/api/v1/auth/logout')
        ->assertUnauthorized();
});

it('refuse un accès non authentifié', function () {
    $this->postJson('/api/v1/auth/logout')->assertUnauthorized();
});
