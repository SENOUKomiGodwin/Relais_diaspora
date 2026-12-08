<?php

use App\Models\Mission;

/*
|--------------------------------------------------------------------------
| GET /api/v1/missions — mes missions, filtre status, pagination
|--------------------------------------------------------------------------
*/

it('ne liste que MES missions (client ou intervenant)', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $otherClient = clientUser();
    $otherProvider = validatedProvider();

    makeMission($client, $provider);
    makeMission($client, validatedProvider(), 'en_cours');
    makeMission($otherClient, $otherProvider);

    $asClient = $this->actingAs($client, 'sanctum')
        ->getJson('/api/v1/missions')
        ->assertOk();

    expect($asClient->json('data'))->toHaveCount(2);

    $asProvider = $this->actingAs($provider, 'sanctum')
        ->getJson('/api/v1/missions')
        ->assertOk();

    expect($asProvider->json('data'))->toHaveCount(1);

    // Un utilisateur sans mission : liste vide, pas d'erreur.
    $this->actingAs(clientUser(), 'sanctum')
        ->getJson('/api/v1/missions')
        ->assertOk()
        ->assertJsonCount(0, 'data');
});

it('filtre par status', function () {
    $client = clientUser();
    makeMission($client, validatedProvider(), 'attribuee');
    makeMission($client, validatedProvider(), 'en_cours');
    makeMission($client, validatedProvider(), 'livree');

    $response = $this->actingAs($client, 'sanctum')
        ->getJson('/api/v1/missions?status=en_cours')
        ->assertOk();

    expect($response->json('data'))->toHaveCount(1)
        ->and($response->json('data.0.status'))->toBe('en_cours');
});

it('rejette un status de filtre invalide (422)', function () {
    $this->actingAs(clientUser(), 'sanctum')
        ->getJson('/api/v1/missions?status=inconnu')
        ->assertUnprocessable();
});

it('pagine les résultats', function () {
    $client = clientUser();
    foreach (range(1, 21) as $i) {
        makeMission($client, validatedProvider());
    }

    $page1 = $this->actingAs($client, 'sanctum')
        ->getJson('/api/v1/missions')
        ->assertOk();

    expect($page1->json('data'))->toHaveCount(20)
        ->and($page1->json('meta.total'))->toBe(21);
});

it('sans jeton : 401', function () {
    $this->getJson('/api/v1/missions')->assertUnauthorized();
});
