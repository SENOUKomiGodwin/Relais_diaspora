<?php

use App\Models\Payment;
use Illuminate\Support\Str;

/*
|--------------------------------------------------------------------------
| J6 — POST /payments : initiation idempotente du paiement
|--------------------------------------------------------------------------
*/

function initiatePaymentPayload(string $missionId): array
{
    return ['mission_id' => $missionId];
}

it('exige un jeton (401)', function () {
    $mission = makeMission(clientUser(), validatedProvider());

    $this->postJson('/api/v1/payments', initiatePaymentPayload($mission->id))
        ->assertUnauthorized();
});

it('réserve l\'initiation au client de la mission (403 pour un tiers et un intervenant)', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider);
    $outsider = clientUser();

    $this->actingAs($outsider, 'sanctum')
        ->withHeader('Idempotency-Key', 'key-outsider')
        ->postJson('/api/v1/payments', initiatePaymentPayload($mission->id))
        ->assertForbidden();

    $this->actingAs($provider, 'sanctum')
        ->withHeader('Idempotency-Key', 'key-provider')
        ->postJson('/api/v1/payments', initiatePaymentPayload($mission->id))
        ->assertForbidden();
});

it('exige l\'en-tête Idempotency-Key (422 sinon)', function () {
    $client = clientUser();
    $mission = makeMission($client, validatedProvider());

    $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/payments', initiatePaymentPayload($mission->id))
        ->assertUnprocessable()
        ->assertJsonValidationErrors('Idempotency-Key');
});

it('crée le paiement au prix de l\'offre retenue, jamais au montant de la requête (201)', function () {
    $client = clientUser();
    $mission = makeMission($client, validatedProvider());
    // L'offre de makeMission vaut 10 000 XOF.

    $response = $this->actingAs($client, 'sanctum')
        ->withHeader('Idempotency-Key', 'key-1')
        ->postJson('/api/v1/payments', [
            'mission_id' => $mission->id,
            // Montant volontairement fourni : il doit être IGNORÉ.
            'amount_xof' => 1,
        ])
        ->assertCreated();

    $payment = Payment::where('idempotency_key', 'key-1')->sole();
    expect($payment->amount_xof)->toBe(10000)
        ->and($payment->status->value)->toBe('attente_fonds')
        ->and($payment->mission_id)->toBe($mission->id)
        ->and($payment->payer_id)->toBe($client->id);

    $data = $response->json('data');
    expect($data['amount_xof'])->toBe(10000)
        ->and($data['status'])->toBe('attente_fonds');
    assertNoContactFields($data);
});

it('renvoie le MÊME paiement pour une clé rejouée (200, aucun nouvel effet)', function () {
    $client = clientUser();
    $mission = makeMission($client, validatedProvider());

    $first = $this->actingAs($client, 'sanctum')
        ->withHeader('Idempotency-Key', 'key-replay')
        ->postJson('/api/v1/payments', initiatePaymentPayload($mission->id))
        ->assertCreated();

    $second = $this->actingAs($client, 'sanctum')
        ->withHeader('Idempotency-Key', 'key-replay')
        ->postJson('/api/v1/payments', initiatePaymentPayload($mission->id))
        ->assertOk();

    expect($second->json('data.id'))->toBe($first->json('data.id'))
        ->and(Payment::count())->toBe(1);
});

it('refuse une seconde clé sur une mission déjà payée (409)', function () {
    $client = clientUser();
    $mission = makeMission($client, validatedProvider());

    $this->actingAs($client, 'sanctum')
        ->withHeader('Idempotency-Key', 'key-a')
        ->postJson('/api/v1/payments', initiatePaymentPayload($mission->id))
        ->assertCreated();

    $this->actingAs($client, 'sanctum')
        ->withHeader('Idempotency-Key', 'key-b')
        ->postJson('/api/v1/payments', initiatePaymentPayload($mission->id))
        ->assertStatus(409);

    expect(Payment::count())->toBe(1);
});

it('refuse de payer une mission annulée ou confirmée (409)', function () {
    $client = clientUser();
    $provider = validatedProvider();

    foreach (['annulee', 'confirmee'] as $status) {
        $mission = makeMission($client, $provider, $status);

        $this->actingAs($client, 'sanctum')
            ->withHeader('Idempotency-Key', 'key-'.$status)
            ->postJson('/api/v1/payments', initiatePaymentPayload($mission->id))
            ->assertStatus(409);
    }

    expect(Payment::count())->toBe(0);
});

it('retourne 404 pour une mission inexistante', function () {
    $client = clientUser();

    $this->actingAs($client, 'sanctum')
        ->withHeader('Idempotency-Key', 'key-404')
        ->postJson('/api/v1/payments', initiatePaymentPayload((string) Str::uuid()))
        ->assertNotFound();
});

it('limite l\'initiation à 10 requêtes par minute (429)', function () {
    $client = clientUser();
    $mission = makeMission($client, validatedProvider());

    // La même clé : les 10 premières passent (201 puis 200),
    // la 11e est freinée par le limiteur `payments`.
    for ($i = 1; $i <= 10; $i++) {
        $this->actingAs($client, 'sanctum')
            ->withHeader('Idempotency-Key', 'key-throttle')
            ->postJson('/api/v1/payments', initiatePaymentPayload($mission->id))
            ->assertSuccessful();
    }

    $this->actingAs($client, 'sanctum')
        ->withHeader('Idempotency-Key', 'key-throttle')
        ->postJson('/api/v1/payments', initiatePaymentPayload($mission->id))
        ->assertStatus(429);
});
