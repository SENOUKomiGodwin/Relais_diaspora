<?php

use App\Models\User;

/*
|--------------------------------------------------------------------------
| GET /api/v1/me — profil de l'utilisateur courant
|--------------------------------------------------------------------------
|
| La réponse ne contient JAMAIS d'e-mail ni de téléphone, quel que
| soit le rôle. `validation_status` et `kind` ne sont renseignés
| que pour un intervenant (null sinon).
|
*/

it('renvoie le profil exact d\'un client', function () {
    $user = clientUser();

    $response = $this->actingAs($user, 'sanctum')
        ->getJson('/api/v1/me')
        ->assertOk();

    $response->assertExactJson([
        'data' => [
            'id' => $user->id,
            'pseudo' => $user->pseudo,
            'role' => 'client',
            'status' => $user->status->value,
            'validation_status' => null,
            'kind' => null,
            'chat_policy_accepted' => false,
            'restricted_until' => null,
        ],
    ]);
});

it('renvoie validation_status et kind pour un intervenant en attente', function () {
    $user = pendingProvider();

    $this->actingAs($user, 'sanctum')
        ->getJson('/api/v1/me')
        ->assertOk()
        ->assertJsonPath('data.validation_status', 'en_attente')
        ->assertJsonPath('data.kind', 'prestataire')
        ->assertJsonPath('data.role', 'intervenant');
});

it('renvoie validation_status valide pour un intervenant validé', function () {
    $user = validatedProvider();

    $this->actingAs($user, 'sanctum')
        ->getJson('/api/v1/me')
        ->assertOk()
        ->assertJsonPath('data.validation_status', 'valide');
});

it('expose chat_policy_accepted et restricted_until', function () {
    $user = acceptChatPolicy(clientUser());
    $user->forceFill(['restricted_until' => now()->addDay()])->save();
    $user = $user->fresh();
    $user->forceFill(['status' => 'restreint'])->save();

    $this->actingAs($user, 'sanctum')
        ->getJson('/api/v1/me')
        ->assertOk()
        ->assertJsonPath('data.chat_policy_accepted', true)
        ->assertJsonPath('data.restricted_until', $user->restricted_until->toIso8601String());
});

it('n\'expose ni e-mail ni téléphone pour aucun rôle', function () {
    $users = [
        clientUser(),
        pendingProvider(),
        validatedProvider(),
        backofficeUser(),
        User::factory()->admin()->create(),
    ];

    foreach ($users as $user) {
        $response = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/me')
            ->assertOk();

        assertNoContactFields($response->json());
        expect($response->getContent())
            ->not->toContain($user->email)
            ->not->toContain((string) $user->phone);
    }
});

it('exige un jeton Sanctum', function () {
    $this->getJson('/api/v1/me')->assertUnauthorized();
});
