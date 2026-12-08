<?php

/*
|--------------------------------------------------------------------------
| GET /api/v1/requests/{id}/offers — visibilité des offres
|--------------------------------------------------------------------------
*/

it('le client auteur voit toutes les offres', function () {
    $client = clientUser();
    $request = makeRequest($client);
    $providerA = validatedProvider();
    $providerB = validatedProvider();

    makeOffer($request, $providerA, ['price_xof' => 10000]);
    makeOffer($request, $providerB, ['price_xof' => 15000]);

    $response = $this->actingAs($client, 'sanctum')
        ->getJson("/api/v1/requests/{$request->id}/offers")
        ->assertOk();

    expect(collect($response->json('data'))->pluck('price_xof')->sort()->values()->all())
        ->toBe([10000, 15000]);
});

it('un intervenant ne voit que sa propre offre', function () {
    $request = makeRequest(clientUser());
    $providerA = validatedProvider();
    $providerB = validatedProvider();

    makeOffer($request, $providerA, ['price_xof' => 10000]);
    makeOffer($request, $providerB, ['price_xof' => 15000]);

    $response = $this->actingAs($providerA, 'sanctum')
        ->getJson("/api/v1/requests/{$request->id}/offers")
        ->assertOk();

    expect(collect($response->json('data')))->toHaveCount(1)
        ->and($response->json('data.0.price_xof'))->toBe(10000);
});

it('un intervenant sans offre reçoit 200 avec une liste vide', function () {
    // Décision J4 : plus de 403 — la route renvoie toujours du
    // vide à un intervenant validé sans offre sur la demande.
    $request = makeRequest(clientUser());
    $provider = validatedProvider();
    makeOffer($request, validatedProvider());

    $response = $this->actingAs($provider, 'sanctum')
        ->getJson("/api/v1/requests/{$request->id}/offers")
        ->assertOk();

    expect($response->json('data'))->toBe([]);
});

it('un intervenant non validé reçoit 403', function () {
    $request = makeRequest(clientUser());

    $this->actingAs(pendingProvider(), 'sanctum')
        ->getJson("/api/v1/requests/{$request->id}/offers")
        ->assertForbidden();
});

it('un autre client ne voit pas les offres (403)', function () {
    $request = makeRequest(clientUser());
    makeOffer($request, validatedProvider());

    $this->actingAs(clientUser(), 'sanctum')
        ->getJson("/api/v1/requests/{$request->id}/offers")
        ->assertForbidden();
});
