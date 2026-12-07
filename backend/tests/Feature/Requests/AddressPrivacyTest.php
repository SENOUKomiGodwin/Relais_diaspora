<?php

use App\Domains\Requests\Domain\RequestStatus;
use App\Models\Mission;
use App\Models\Offer;
use App\Models\ServiceRequest;
use App\Models\User;

/*
|--------------------------------------------------------------------------
| address_private : visible UNIQUEMENT par le client auteur et, après
| attribution, par l'intervenant de la mission. Jamais ailleurs.
|--------------------------------------------------------------------------
*/

function maisonRequest(User $client): ServiceRequest
{
    return makeRequest($client, [
        'type' => 'maison',
        'title' => 'Gardiennage',
        'address_private' => 'ADRESSE_SECRETE_VILLA_12',
        'details' => [
            'period_start' => now()->addDay()->toIso8601String(),
            'period_end' => now()->addDays(5)->toIso8601String(),
        ],
    ]);
}

function attribuer(ServiceRequest $request, User $client, User $provider): Mission
{
    $offer = Offer::create([
        'request_id' => $request->id,
        'provider_id' => $provider->id,
        'price_xof' => 10000,
        'delay_hours' => 24,
        'status' => 'acceptee',
    ]);
    $request->update(['status' => RequestStatus::Attribuee->value]);

    return Mission::create([
        'request_id' => $request->id,
        'offer_id' => $offer->id,
        'client_id' => $client->id,
        'provider_id' => $provider->id,
        'status' => 'attribuee',
    ]);
}

it('le client auteur voit address_private dans le détail', function () {
    $client = clientUser();
    $request = maisonRequest($client);

    $this->actingAs($client, 'sanctum')
        ->getJson("/api/v1/requests/{$request->id}")
        ->assertOk()
        ->assertJsonPath('data.address_private', 'ADRESSE_SECRETE_VILLA_12');
});

it('address_private est invisible pour un intervenant avant attribution, même avec une offre', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $request = maisonRequest($client);

    // Le provider dépose une offre : il voit la demande mais pas l'adresse.
    makeOffer($request, $provider);

    $detail = $this->actingAs($provider, 'sanctum')
        ->getJson("/api/v1/requests/{$request->id}")
        ->assertOk();

    expect($detail->json())->not->toHaveKey('address_private')
        ->and(json_encode($detail->json()))->not->toContain('ADRESSE_SECRETE_VILLA_12');
});

it('l\'intervenant retenu voit address_private après attribution', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $request = maisonRequest($client);
    attribuer($request, $client, $provider);

    $this->actingAs($provider, 'sanctum')
        ->getJson("/api/v1/requests/{$request->id}")
        ->assertOk()
        ->assertJsonPath('data.address_private', 'ADRESSE_SECRETE_VILLA_12');
});

it('un intervenant NON retenu ne voit pas address_private après attribution', function () {
    $client = clientUser();
    $providerA = validatedProvider();
    $providerB = validatedProvider();
    $request = maisonRequest($client);

    // Les deux ont des offres ; A est retenu (offre acceptee), B refusé.
    $offerA = makeOffer($request, $providerA, ['status' => 'acceptee']);
    makeOffer($request, $providerB, ['status' => 'refusee']);
    $request->update(['status' => RequestStatus::Attribuee->value]);
    Mission::create([
        'request_id' => $request->id,
        'offer_id' => $offerA->id,
        'client_id' => $client->id,
        'provider_id' => $providerA->id,
        'status' => 'attribuee',
    ]);

    $response = $this->actingAs($providerB, 'sanctum')
        ->getJson("/api/v1/requests/{$request->id}")
        ->assertOk();

    expect($response->json('data'))->not->toHaveKey('address_private')
        ->and(json_encode($response->json()))->not->toContain('ADRESSE_SECRETE_VILLA_12');
});

it('address_private figure dans la liste du client auteur mais jamais pour le back-office', function () {
    $client = clientUser();
    $other = clientUser();
    maisonRequest($client);

    $list = $this->actingAs($client, 'sanctum')->getJson('/api/v1/requests')->assertOk();
    expect(json_encode($list->json()))->toContain('ADRESSE_SECRETE_VILLA_12');

    // Le back-office voit la demande mais pas l'adresse privée.
    $adminList = $this->actingAs(backofficeUser(), 'sanctum')->getJson('/api/v1/requests')->assertOk();
    expect(json_encode($adminList->json()))->not->toContain('ADRESSE_SECRETE_VILLA_12');
});
