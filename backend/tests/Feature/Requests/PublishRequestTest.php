<?php

use App\Domains\Requests\Domain\RequestStatus;
use App\Models\ServiceRequest;

/*
|--------------------------------------------------------------------------
| POST /api/v1/requests — publication d'une demande (client)
|--------------------------------------------------------------------------
*/

it('publie une demande valide pour chacun des 4 types', function (string $type) {
    $client = clientUser();

    $response = $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', validPayloadFor($type))
        ->assertCreated();

    $response->assertJsonPath('data.type', $type)
        ->assertJsonPath('data.status', RequestStatus::Publiee->value)
        ->assertJsonPath('data.client.id', $client->id);

    // Jamais de contact dans la réponse.
    assertNoContactFields($response->json());
})->with(['course', 'service', 'maison', 'construction']);

it('enregistre les lignes items d\'une course en base', function () {
    $client = clientUser();

    $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', validPayloadFor('course'))
        ->assertCreated();

    $request = ServiceRequest::sole();
    expect($request->items)->toHaveCount(1)
        ->and($request->items->first()->label)->toBe('Riz')
        ->and($request->items->first()->quantity)->toBe(2);
});

it('refuse une clé inconnue dans details (422, pas ignorée)', function () {
    $client = clientUser();
    $payload = validPayloadFor('course');
    $payload['details']['adresse_secrete'] = 'ne doit pas passer';

    $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors('details');
});

it('refuse une clé inconnue dans une ligne items', function () {
    $client = clientUser();
    $payload = validPayloadFor('course');
    $payload['items'][0]['prix_negocie'] = 5;

    $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', $payload)
        ->assertUnprocessable();
});

it('refuse une clé inconnue dans un jalon construction', function () {
    $client = clientUser();
    $payload = validPayloadFor('construction');
    $payload['details']['milestones'] = [['label' => 'Gros œuvre', 'amount_xof' => 50000, 'note' => 'hack']];

    $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', $payload)
        ->assertUnprocessable();
});

it('exige le budget maximum pour une course', function () {
    $client = clientUser();
    $payload = validPayloadFor('course');
    unset($payload['budget_max_xof']);

    $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors('budget_max_xof');
});

it('exige address_private pour une maison', function () {
    $client = clientUser();
    $payload = validPayloadFor('maison');
    unset($payload['address_private']);

    $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors('address_private');
});

it('exige au moins une ligne items pour une course', function () {
    $client = clientUser();
    $payload = validPayloadFor('course');
    $payload['items'] = [];

    $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors('items');
});

it('refuse un montant nul ou négatif', function () {
    $client = clientUser();
    $payload = validPayloadFor('course');
    $payload['budget_max_xof'] = 0;

    $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', $payload)
        ->assertUnprocessable();

    $payload['budget_max_xof'] = -500;
    $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', $payload)
        ->assertUnprocessable();
});

it('refuse une période de gardiennage incohérente (fin avant début)', function () {
    $client = clientUser();
    $payload = validPayloadFor('maison');
    $payload['details']['period_start'] = now()->addDays(10)->toIso8601String();
    $payload['details']['period_end'] = now()->addDay()->toIso8601String();

    $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', $payload)
        ->assertUnprocessable();
});

it('refuse un deadline_at dans le passé', function () {
    $client = clientUser();
    $payload = validPayloadFor('service');
    $payload['deadline_at'] = now()->subDay()->toIso8601String();

    $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors('deadline_at');
});

it('ignore status et client_id forgés dans la requête', function () {
    $client = clientUser();
    $other = clientUser();
    $payload = validPayloadFor('service');
    $payload['status'] = 'attribuee';
    $payload['client_id'] = $other->id;
    $payload['id'] = '00000000-0000-0000-0000-000000000000';

    $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', $payload)
        ->assertCreated()
        ->assertJsonPath('data.status', RequestStatus::Publiee->value)
        ->assertJsonPath('data.client.id', $client->id);

    expect(ServiceRequest::sole()->client_id)->toBe($client->id);
});

it('refuse un type de demande inconnu', function () {
    $client = clientUser();
    $payload = validPayloadFor('course');
    $payload['type'] = 'transport';

    $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors('type');
});

it('interdit à un intervenant de publier (403)', function () {
    $provider = validatedProvider();

    $this->actingAs($provider, 'sanctum')
        ->postJson('/api/v1/requests', validPayloadFor('service'))
        ->assertForbidden();
});

it('exige un jeton (401)', function () {
    $this->postJson('/api/v1/requests', validPayloadFor('service'))
        ->assertUnauthorized();
});
