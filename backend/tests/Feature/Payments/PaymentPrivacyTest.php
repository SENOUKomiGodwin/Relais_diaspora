<?php

use App\Models\Payment;
use App\Models\User;

/*
|--------------------------------------------------------------------------
| J6 — confidentialité : droits par objet sur les routes paiement
|--------------------------------------------------------------------------
|
| Un tiers (ni client, ni intervenant, ni back-office) ne doit
| RIEN voir ni modifier : 403 partout. Le back-office lit le
# paiement (suivi/litiges) mais ne peut pas agir à la place
# des participants (OTP, litige → 403 via le cas d'usage).
|
*/

function outsider(): User
{
    return clientUser();
}

it('interdit tout accès à un tiers sur les routes paiement (403)', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'livree');
    $outsider = outsider();

    $this->actingAs($client, 'sanctum')
        ->withHeader('Idempotency-Key', 'key-priv')
        ->postJson('/api/v1/payments', ['mission_id' => $mission->id])
        ->assertCreated();
    $payment = Payment::sole();
    drivePayment($this, $payment, 'funds_received');

    $this->actingAs($outsider, 'sanctum')
        ->getJson("/api/v1/payments/{$payment->id}")
        ->assertForbidden();

    $this->actingAs($outsider, 'sanctum')
        ->getJson("/api/v1/payments/{$payment->id}/receipt")
        ->assertForbidden();

    $this->actingAs($outsider, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/otp")
        ->assertForbidden();

    $this->actingAs($outsider, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/confirm", ['otp' => '123456'])
        ->assertForbidden();

    $this->actingAs($outsider, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/dispute", ['reason' => 'test'])
        ->assertForbidden();
});

it('laisse le back-office lire le paiement mais pas confirmer ni contester (403)', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $backoffice = backofficeUser();
    $mission = makeMission($client, $provider, 'livree');

    $this->actingAs($client, 'sanctum')
        ->withHeader('Idempotency-Key', 'key-bo')
        ->postJson('/api/v1/payments', ['mission_id' => $mission->id])
        ->assertCreated();
    $payment = Payment::sole();
    drivePayment($this, $payment, 'funds_received');

    // Lecture autorisée (suivi des litiges).
    $this->actingAs($backoffice, 'sanctum')
        ->getJson("/api/v1/payments/{$payment->id}")
        ->assertOk();

    // Mais ni OTP ni litige à sa place : le rôle attendud
    // dans PaymentOtp/OpenDispute est celui du participant.
    $this->actingAs($backoffice, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/otp")
        ->assertForbidden();

    $this->actingAs($backoffice, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/dispute", ['reason' => 'test'])
        ->assertForbidden();
});

it('n\'expose aucun champ de contact dans les réponses paiement', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'livree');

    $response = $this->actingAs($client, 'sanctum')
        ->withHeader('Idempotency-Key', 'key-conf')
        ->postJson('/api/v1/payments', ['mission_id' => $mission->id])
        ->assertCreated();

    assertNoContactFields($response->json());
    assertNoContactFields($this->actingAs($client, 'sanctum')->getJson('/api/v1/payments/'.Payment::sole()->id)->json());
});
