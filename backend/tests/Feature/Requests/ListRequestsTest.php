<?php

use App\Domains\Requests\Domain\RequestStatus;
use App\Domains\Requests\Domain\RequestType;

/*
|--------------------------------------------------------------------------
| GET /api/v1/requests — liste paginée et visibilité par rôle
|--------------------------------------------------------------------------
*/

it('un client ne voit que ses propres demandes', function () {
    $client = clientUser();
    $other = clientUser();

    makeRequest($client, ['title' => 'La mienne']);
    makeRequest($other, ['title' => 'Pas la mienne']);

    $response = $this->actingAs($client, 'sanctum')
        ->getJson('/api/v1/requests')
        ->assertOk();

    $titles = collect($response->json('data'))->pluck('title');
    expect($titles)->toContain('La mienne')
        ->not->toContain('Pas la mienne');
});

it('un intervenant validé voit les demandes publiées', function () {
    $client = clientUser();
    $provider = validatedProvider();

    makeRequest($client, ['status' => RequestStatus::Publiee->value]);
    makeRequest($client, ['status' => RequestStatus::Attribuee->value]);

    $response = $this->actingAs($provider, 'sanctum')
        ->getJson('/api/v1/requests')
        ->assertOk();

    // Sans offre déposée, seule la demande publiée est visible.
    expect(collect($response->json('data')))->toHaveCount(1)
        ->and($response->json('data.0.status'))->toBe('publiee');
});

it('un intervenant voit aussi une demande où il a déposé une offre', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $request = makeRequest($client, ['status' => RequestStatus::Attribuee->value]);
    makeOffer($request, $provider);

    $response = $this->actingAs($provider, 'sanctum')
        ->getJson('/api/v1/requests')
        ->assertOk();

    expect(collect($response->json('data'))->pluck('id'))->toContain($request->id);
});

it('un intervenant non validé reçoit 403 sur la liste', function () {
    $provider = pendingProvider();

    $this->actingAs($provider, 'sanctum')
        ->getJson('/api/v1/requests')
        ->assertForbidden();
});

it('le back-office voit toutes les demandes', function () {
    $client = clientUser();
    $backoffice = backofficeUser();

    makeRequest($client);
    makeRequest($client, ['status' => RequestStatus::Annulee->value]);

    $response = $this->actingAs($backoffice, 'sanctum')
        ->getJson('/api/v1/requests')
        ->assertOk();

    expect(collect($response->json('data')))->toHaveCount(2);
});

it('filtre par type et par status', function () {
    $client = clientUser();
    makeRequest($client, ['type' => RequestType::Course->value, 'title' => 'Course']);
    makeRequest($client, ['type' => RequestType::Service->value, 'title' => 'Service']);
    makeRequest($client, ['type' => RequestType::Course->value, 'title' => 'Course annulée', 'status' => RequestStatus::Annulee->value]);

    $this->actingAs($client, 'sanctum')
        ->getJson('/api/v1/requests?type=course')
        ->assertOk()
        ->assertJsonCount(2, 'data');

    $this->actingAs($client, 'sanctum')
        ->getJson('/api/v1/requests?type=course&status=publiee')
        ->assertOk()
        ->assertJsonCount(1, 'data');

    $this->actingAs($client, 'sanctum')
        ->getJson('/api/v1/requests?status=annulee')
        ->assertOk()
        ->assertJsonCount(1, 'data');
});

it('rejette un filtre type inconnu en 422', function () {
    $client = clientUser();

    $this->actingAs($client, 'sanctum')
        ->getJson('/api/v1/requests?type=inconnu')
        ->assertUnprocessable();
});

it('pagine les résultats', function () {
    $client = clientUser();

    for ($i = 0; $i < 16; $i++) {
        makeRequest($client, ['title' => "Demande {$i}"]);
    }

    $page1 = $this->actingAs($client, 'sanctum')
        ->getJson('/api/v1/requests')
        ->assertOk();

    $page2 = $this->actingAs($client, 'sanctum')
        ->getJson('/api/v1/requests?page=2')
        ->assertOk();

    expect($page1->json('data'))->toHaveCount(15)
        ->and($page2->json('data'))->toHaveCount(1);
});
