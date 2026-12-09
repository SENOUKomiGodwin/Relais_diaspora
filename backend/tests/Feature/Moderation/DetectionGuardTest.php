<?php

use App\Models\Alert;
use App\Models\Detection;
use App\Models\Message;
use App\Models\Offer;
use App\Models\ServiceRequest;

/*
|--------------------------------------------------------------------------
| J5 — ContactGuard branché sur tous les textes libres :
| requests.title/description, details et items.label,
| offers.message, mission_steps.note. Masquage + warnings.
|--------------------------------------------------------------------------
*/

it('masque un numéro dans le titre d’une demande et renvoie warnings', function () {
    $client = clientUser();

    $response = $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', array_replace_recursive(validPayloadFor('service'), [
            'title' => 'Ménage, appelez-moi au 90 12 34 56',
        ]))
        ->assertCreated();

    expect($response->json('warnings'))->toBeArray()->not->toBeEmpty();
    expect($response->json('data.title'))->not->toContain('90 12 34 56');

    $request = ServiceRequest::sole();
    expect($request->title)->not->toContain('90 12 34 56');

    $detection = Detection::sole();
    expect($detection->source_type)->toBe('request')
        ->and($detection->source_id)->toBe($request->id)
        ->and($detection->decision->value)->toBe('mask');
});

it('masque les textes de details et items.label', function () {
    $client = clientUser();

    $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', array_replace_recursive(validPayloadFor('course'), [
            'details' => [
                'pickup_place' => 'Marché, mon mail est moi@gmail.com',
                'delivery_place' => 'Domicile',
            ],
            'items' => [['label' => 'Riz, tel 90 12 34 56', 'quantity' => 2]],
        ]))
        ->assertCreated();

    $request = ServiceRequest::sole();
    expect(json_encode($request->details))->not->toContain('gmail.com')
        ->and(json_encode($request->details))->not->toContain('90 12 34 56');

    $item = $request->items()->sole();
    expect($item->label)->not->toContain('90 12 34 56');
});

it('laisse passer une demande sans contact (pas de warnings)', function () {
    $client = clientUser();

    $response = $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', validPayloadFor('service'))
        ->assertCreated();

    expect($response->json('warnings') ?? [])->toBeEmpty();
    expect(Detection::count())->toBe(0);
});

it('rejette en 422 une demande avec coordonnées manifestes', function () {
    $client = clientUser();

    $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', array_replace_recursive(validPayloadFor('service'), [
            'title' => 'Devis, numéro du responsable 90 12 34 56',
        ]))
        ->assertStatus(422);

    expect(ServiceRequest::count())->toBe(0);
    expect(Detection::sole()->decision->value)->toBe('block');
});

it('masque le message d’une offre et renvoie warnings', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $request = makeRequest($client);

    $response = $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/offers", [
            'price_xof' => 10000,
            'delay_hours' => 24,
            'message' => 'Disponible, whatsapp @koffi_go',
        ])
        ->assertCreated();

    expect($response->json('warnings'))->toBeArray()->not->toBeEmpty();
    expect($response->json('data.message'))->not->toContain('@koffi_go');

    $offer = Offer::sole();
    expect($offer->message)->not->toContain('@koffi_go');
    expect(Detection::sole()->source_type)->toBe('offer')
        ->and(Detection::sole()->source_id)->toBe($offer->id);
});

it('masque la note d’une étape de mission', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider);

    $response = $this->actingAs($provider, 'sanctum')
        ->post("/api/v1/missions/{$mission->id}/steps", [
            'status' => 'en_cours',
            'note' => 'Je commence, appelez-moi au 90 12 34 56',
        ])
        ->assertCreated();

    expect($response->json('warnings'))->toBeArray()->not->toBeEmpty();
    expect($response->json('data.note'))->not->toContain('90 12 34 56');

    $step = $mission->steps()->where('status', 'en_cours')->sole();
    expect($step->note)->not->toContain('90 12 34 56');
    expect(Detection::sole()->source_type)->toBe('step_note')
        ->and(Detection::sole()->source_id)->toBe($step->id);
});

it('interdit les textes libres à un utilisateur restreint (403)', function () {
    $client = clientUser();
    $client->forceFill([
        'status' => 'restreint',
        'restricted_until' => now()->addDays(3),
    ])->save();

    $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', validPayloadFor('service'))
        ->assertForbidden();
});

it('crée une alerte pour une demande de contact du responsable', function () {
    $client = clientUser();

    $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', array_replace_recursive(validPayloadFor('service'), [
            'description' => 'Pouvez-vous me donner le numéro du responsable ?',
        ]))
        ->assertCreated();

    $alert = Alert::sole();
    expect($alert->reason->value)->toBe('manager_contact')
        ->and($alert->status->value)->toBe('ouverte');
});

it('crée une alerte pour une tentative de contournement', function () {
    $client = clientUser();

    $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', array_replace_recursive(validPayloadFor('service'), [
            'description' => 'On peut payer en espèces, sans passer par la plateforme ?',
        ]))
        ->assertCreated();

    expect(Alert::sole()->reason->value)->toBe('circumvention');
});

it('ne crée pas d’alerte pour un simple numéro masqué', function () {
    $client = clientUser();

    $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', array_replace_recursive(validPayloadFor('service'), [
            'title' => 'Courses, appelez-moi au 90 12 34 56',
        ]))
        ->assertCreated();

    expect(Detection::count())->toBe(1)
        ->and(Alert::count())->toBe(0);
});
