<?php

use App\Models\Mission;
use App\Models\Payment;
use Illuminate\Support\Str;

/*
|--------------------------------------------------------------------------
| MissionResource.payment — paiement actif de la mission
|--------------------------------------------------------------------------
|
| `GET /missions/{id}` (et la liste) exposent `payment`
| {id, status, amount_xof} aux deux participants uniquement,
| `null` quand il n'y a pas de paiement actif. Aucune donnée
| personnelle dans l'objet.
|
*/

function makePaymentFor(Mission $mission, string $status = 'sequestre'): Payment
{
    return Payment::create([
        'mission_id' => $mission->id,
        'payer_id' => $mission->client_id,
        'amount_xof' => 10000,
        'status' => $status,
        'idempotency_key' => 'test-'.Str::random(12),
    ]);
}

it('expose le paiement actif aux deux participants', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'en_cours');
    $payment = makePaymentFor($mission);

    foreach ([$client, $provider] as $user) {
        $this->actingAs($user, 'sanctum')
            ->getJson("/api/v1/missions/{$mission->id}")
            ->assertOk()
            ->assertJsonPath('data.payment.id', $payment->id)
            ->assertJsonPath('data.payment.status', 'sequestre')
            ->assertJsonPath('data.payment.amount_xof', 10000);
    }
});

it('renvoie payment null quand la mission n\'a pas de paiement', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider);

    $this->actingAs($client, 'sanctum')
        ->getJson("/api/v1/missions/{$mission->id}")
        ->assertOk()
        ->assertJsonPath('data.payment', null);
});

it('ignore les paiements échoués ou remboursés', function (string $status) {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'en_cours');
    makePaymentFor($mission, $status);

    $this->actingAs($client, 'sanctum')
        ->getJson("/api/v1/missions/{$mission->id}")
        ->assertOk()
        ->assertJsonPath('data.payment', null);
})->with(['echoue', 'rembourse']);

it('n\'expose aucun paiement à un tiers', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'en_cours');
    $payment = makePaymentFor($mission);
    $outsider = clientUser();

    $this->actingAs($outsider, 'sanctum')
        ->getJson("/api/v1/missions/{$mission->id}")
        ->assertForbidden();

    expect($this->actingAs($outsider, 'sanctum')
        ->getJson('/api/v1/missions')
        ->assertOk()
        ->json('data'))->toBeEmpty();
});

it('expose le paiement dans la liste de mes missions', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'en_cours');
    $payment = makePaymentFor($mission);

    $this->actingAs($client, 'sanctum')
        ->getJson('/api/v1/missions')
        ->assertOk()
        ->assertJsonPath('data.0.payment.id', $payment->id);
});
