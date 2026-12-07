<?php

use App\Domains\Requests\Domain\RequestStatus;

/*
|--------------------------------------------------------------------------
| POST /api/v1/requests/{id}/cancel — annulation par le client auteur
|--------------------------------------------------------------------------
*/

it('le client auteur annule une demande publiée', function () {
    $client = clientUser();
    $request = makeRequest($client);

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/cancel")
        ->assertOk()
        ->assertJsonPath('data.status', RequestStatus::Annulee->value);

    expect($request->fresh()->status)->toBe(RequestStatus::Annulee);
});

it('refuse l\'annulation d\'une demande attribuée (409)', function () {
    $client = clientUser();
    $request = makeRequest($client, ['status' => RequestStatus::Attribuee->value]);

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/cancel")
        ->assertConflict();
});

it('refuse l\'annulation d\'une demande déjà annulée (409)', function () {
    $client = clientUser();
    $request = makeRequest($client, ['status' => RequestStatus::Annulee->value]);

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/cancel")
        ->assertConflict();
});

it('un autre client ne peut pas annuler (403)', function () {
    $request = makeRequest(clientUser());

    $this->actingAs(clientUser(), 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/cancel")
        ->assertForbidden();
});

it('un intervenant ne peut pas annuler (403)', function () {
    $request = makeRequest(clientUser());

    $this->actingAs(validatedProvider(), 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/cancel")
        ->assertForbidden();
});
