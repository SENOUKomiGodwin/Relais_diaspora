<?php

use App\Domains\Requests\Domain\MissionStatus;
use App\Domains\Requests\Domain\RequestStatus;
use App\Models\Mission;
use App\Models\MissionStep;
use Illuminate\Database\UniqueConstraintViolationException;

/*
|--------------------------------------------------------------------------
| POST /api/v1/requests/{id}/offers/{offerId}/accept — attribution
|--------------------------------------------------------------------------
*/

it('attribue la demande, crée la mission et sa première étape', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $provider2 = validatedProvider();
    $request = makeRequest($client);
    $chosen = makeOffer($request, $provider);
    $other = makeOffer($request, $provider2);

    $response = $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/offers/{$chosen->id}/accept")
        ->assertCreated();

    // États finaux
    expect($request->fresh()->status)->toBe(RequestStatus::Attribuee)
        ->and($chosen->fresh()->status->value)->toBe('acceptee')
        ->and($other->fresh()->status->value)->toBe('refusee');

    // Une seule mission, liée à la demande, l'offre, le client et le provider.
    $mission = Mission::sole();
    expect($mission->request_id)->toBe($request->id)
        ->and($mission->offer_id)->toBe($chosen->id)
        ->and($mission->client_id)->toBe($client->id)
        ->and($mission->provider_id)->toBe($provider->id)
        ->and($mission->status)->toBe(MissionStatus::Attribuee);

    // Première étape créée, acteur = client.
    $step = MissionStep::sole();
    expect($step->mission_id)->toBe($mission->id)
        ->and($step->actor_id)->toBe($client->id);

    $response->assertJsonPath('data.status', 'attribuee')
        ->assertJsonStructure(['data' => ['id', 'status', 'steps']]);
    assertNoContactFields($response->json());
});

it('un autre client ne peut pas accepter (403)', function () {
    $request = makeRequest(clientUser());
    $offer = makeOffer($request, validatedProvider());

    $this->actingAs(clientUser(), 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/offers/{$offer->id}/accept")
        ->assertForbidden();
});

it('un intervenant ne peut pas accepter (403)', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $request = makeRequest($client);
    $offer = makeOffer($request, $provider);

    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/offers/{$offer->id}/accept")
        ->assertForbidden();
});

it('une deuxième acceptation renvoie 409 et ne crée qu\'une mission', function () {
    $client = clientUser();
    $providerA = validatedProvider();
    $providerB = validatedProvider();
    $request = makeRequest($client);
    $offerA = makeOffer($request, $providerA);
    $offerB = makeOffer($request, $providerB);

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/offers/{$offerA->id}/accept")
        ->assertCreated();

    // Réessayer avec la même offre → 409
    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/offers/{$offerA->id}/accept")
        ->assertConflict();

    // Réessayer avec l'autre offre (refusée) → 409
    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/offers/{$offerB->id}/accept")
        ->assertConflict();

    expect(Mission::count())->toBe(1)
        ->and(MissionStep::count())->toBe(1);
});

it('renvoie 404 pour une offre qui n\'appartient pas à la demande', function () {
    $client = clientUser();
    $request = makeRequest($client);
    $otherRequest = makeRequest($client);
    $foreignOffer = makeOffer($otherRequest, validatedProvider());

    // 404 et non 409 : l'offre n'existe pas DANS le contexte de cette
    // demande — on ne révèle pas son existence (comme un id inconnu).
    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/offers/{$foreignOffer->id}/accept")
        ->assertNotFound();
});

it('renvoie 409 si la demande n\'est plus publiée', function () {
    $client = clientUser();
    $request = makeRequest($client, ['status' => RequestStatus::Annulee->value]);
    $offer = makeOffer($request, validatedProvider());

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/offers/{$offer->id}/accept")
        ->assertConflict();
});

it('la contrainte UNIQUE garantit une seule mission par demande', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $request = makeRequest($client);
    $offer = makeOffer($request, $provider);

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/offers/{$offer->id}/accept")
        ->assertCreated();

    // Même en forçant une seconde mission en base, la contrainte unique bloque.
    expect(fn () => Mission::create([
        'request_id' => $request->id,
        'offer_id' => $offer->id,
        'client_id' => $client->id,
        'provider_id' => $provider->id,
        'status' => 'attribuee',
    ]))->toThrow(UniqueConstraintViolationException::class);
});
