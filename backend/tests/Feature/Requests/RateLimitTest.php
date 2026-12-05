<?php

/*
|--------------------------------------------------------------------------
| Limitation de débit (Redis) sur POST /requests et POST .../offers
|--------------------------------------------------------------------------
*/

it('limite la publication de demandes à 10 par minute (429 au 11e)', function () {
    $client = clientUser();

    for ($i = 0; $i < 10; $i++) {
        $this->actingAs($client, 'sanctum')
            ->postJson('/api/v1/requests', validPayloadFor('service'))
            ->assertCreated();
    }

    $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', validPayloadFor('service'))
        ->assertTooManyRequests();
});

it('limite le dépôt d\'offres à 20 par minute (429 au 21e)', function () {
    $client = clientUser();
    $provider = validatedProvider();

    // 20 demandes publiées pour avoir 20 cibles d'offres distinctes.
    $requests = collect(range(1, 20))->map(
        fn () => makeRequest($client)
    );

    foreach ($requests as $request) {
        $this->actingAs($provider, 'sanctum')
            ->postJson("/api/v1/requests/{$request->id}/offers", offerPayload())
            ->assertCreated();
    }

    // 21e tentative sur une nouvelle demande → 429
    $extra = makeRequest($client);
    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/requests/{$extra->id}/offers", offerPayload())
        ->assertTooManyRequests();
});

it('la limitation est par utilisateur, pas globale', function () {
    $clientA = clientUser();
    $clientB = clientUser();

    for ($i = 0; $i < 10; $i++) {
        $this->actingAs($clientA, 'sanctum')
            ->postJson('/api/v1/requests', validPayloadFor('service'))
            ->assertCreated();
    }

    // clientA est bloqué, clientB passe encore.
    $this->actingAs($clientA, 'sanctum')
        ->postJson('/api/v1/requests', validPayloadFor('service'))
        ->assertTooManyRequests();

    $this->actingAs($clientB, 'sanctum')
        ->postJson('/api/v1/requests', validPayloadFor('service'))
        ->assertCreated();
});
