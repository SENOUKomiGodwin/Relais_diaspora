<?php

use App\Domains\Requests\Domain\RequestStatus;
use App\Models\Mission;
use App\Models\MissionStep;

/*
|--------------------------------------------------------------------------
| GET /api/v1/requests/{id} — détail et visibilité par objet
|--------------------------------------------------------------------------
*/

it('le client auteur voit le détail de sa demande', function () {
    $client = clientUser();
    $request = makeRequest($client);

    $this->actingAs($client, 'sanctum')
        ->getJson("/api/v1/requests/{$request->id}")
        ->assertOk()
        ->assertJsonPath('data.id', $request->id)
        ->assertJsonPath('data.title', 'Demande test');
});

it('un autre client ne voit pas la demande (403)', function () {
    $request = makeRequest(clientUser());

    $this->actingAs(clientUser(), 'sanctum')
        ->getJson("/api/v1/requests/{$request->id}")
        ->assertForbidden();
});

it('un intervenant validé voit une demande publiée', function () {
    $request = makeRequest(clientUser(), ['status' => RequestStatus::Publiee->value]);
    $provider = validatedProvider();

    $this->actingAs($provider, 'sanctum')
        ->getJson("/api/v1/requests/{$request->id}")
        ->assertOk();
});

it('un intervenant validé ne voit pas une demande attribuée sans offre (403)', function () {
    $request = makeRequest(clientUser(), ['status' => RequestStatus::Attribuee->value]);
    $provider = validatedProvider();

    $this->actingAs($provider, 'sanctum')
        ->getJson("/api/v1/requests/{$request->id}")
        ->assertForbidden();
});

it('un intervenant validé voit une demande attribuée où il a une offre', function () {
    $request = makeRequest(clientUser(), ['status' => RequestStatus::Attribuee->value]);
    $provider = validatedProvider();
    makeOffer($request, $provider, ['status' => 'acceptee']);

    $this->actingAs($provider, 'sanctum')
        ->getJson("/api/v1/requests/{$request->id}")
        ->assertOk();
});

it('un intervenant non validé ne voit aucun détail (403)', function () {
    $request = makeRequest(clientUser(), ['status' => RequestStatus::Publiee->value]);

    $this->actingAs(pendingProvider(), 'sanctum')
        ->getJson("/api/v1/requests/{$request->id}")
        ->assertForbidden();
});

it('le back-office voit le détail de toute demande', function () {
    $request = makeRequest(clientUser(), ['status' => RequestStatus::Annulee->value]);

    $this->actingAs(backofficeUser(), 'sanctum')
        ->getJson("/api/v1/requests/{$request->id}")
        ->assertOk();
});

it('renvoie 404 pour un identifiant inconnu ou non-UUID', function () {
    $client = clientUser();

    $this->actingAs($client, 'sanctum')
        ->getJson('/api/v1/requests/00000000-0000-0000-0000-000000000000')
        ->assertNotFound();

    $this->actingAs($client, 'sanctum')
        ->getJson('/api/v1/requests/pas-un-uuid')
        ->assertNotFound();
});

/*
|--------------------------------------------------------------------------
| GET /api/v1/missions/{id} — lecture réservée aux deux participants
|--------------------------------------------------------------------------
*/

it('les deux participants lisent la mission avec ses étapes', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $request = makeRequest($client, ['status' => RequestStatus::Attribuee->value]);
    $offer = makeOffer($request, $provider, ['status' => 'acceptee']);
    $mission = Mission::create([
        'request_id' => $request->id,
        'offer_id' => $offer->id,
        'client_id' => $client->id,
        'provider_id' => $provider->id,
        'status' => 'attribuee',
    ]);
    MissionStep::create([
        'mission_id' => $mission->id,
        'actor_id' => $client->id,
        'status' => 'attribuee',
    ]);

    foreach ([$client, $provider] as $participant) {
        $response = $this->actingAs($participant, 'sanctum')
            ->getJson("/api/v1/missions/{$mission->id}")
            ->assertOk()
            ->assertJsonPath('data.id', $mission->id);

        expect($response->json('data.steps'))->toHaveCount(1);
        assertNoContactFields($response->json());
    }
});

it('un tiers reçoit 403 sur la mission', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $request = makeRequest($client, ['status' => RequestStatus::Attribuee->value]);
    $offer = makeOffer($request, $provider, ['status' => 'acceptee']);
    $mission = Mission::create([
        'request_id' => $request->id,
        'offer_id' => $offer->id,
        'client_id' => $client->id,
        'provider_id' => $provider->id,
        'status' => 'attribuee',
    ]);

    $this->actingAs(clientUser(), 'sanctum')
        ->getJson("/api/v1/missions/{$mission->id}")
        ->assertForbidden();
});

it('renvoie 404 pour une mission inconnue', function () {
    $this->actingAs(clientUser(), 'sanctum')
        ->getJson('/api/v1/missions/00000000-0000-0000-0000-000000000000')
        ->assertNotFound();
});
