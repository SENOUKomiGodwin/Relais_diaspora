<?php

use App\Models\Payment;
use App\Models\WebhookEvent;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/*
|--------------------------------------------------------------------------
| J6 — POST /webhooks/psp : signature HMAC, horodatage, idempotence,
| transitions pilotées par le PSP
|--------------------------------------------------------------------------
|
| `paymentInState` pilote un paiement réel via les routes et les
# webhooks signés — jamais d'écriture directe en base.
|
*/

function paymentInState(TestCase $t, string $status): Payment
{
    $client = clientUser();
    $mission = makeMission($client, validatedProvider(), 'livree');

    $t->actingAs($client, 'sanctum')
        ->withHeader('Idempotency-Key', 'key-wh-'.bin2hex(random_bytes(4)))
        ->postJson('/api/v1/payments', ['mission_id' => $mission->id])
        ->assertCreated();

    $payment = Payment::sole();

    $toSequestre = function () use ($t, $payment) {
        drivePayment($t, $payment, 'funds_received');
    };
    $toVersement = function () use ($t, $payment, $client, $toSequestre) {
        $toSequestre();
        setPaymentOtp($payment->fresh(), 'release');
        $t->actingAs($client, 'sanctum')
            ->postJson("/api/v1/payments/{$payment->id}/confirm", ['otp' => '123456'])
            ->assertOk();
    };

    return match ($status) {
        'sequestre' => tap($payment, $toSequestre),
        'versement_envoye' => tap($payment, $toVersement),
        'attente_confirmation' => tap($payment, function () use ($t, $payment, $toVersement) {
            $toVersement();
            drivePayment($t, $payment->fresh(), 'payout_sent');
        }),
        default => $payment,
    };
}

it('refuse un webhook sans signature (401)', function () {
    $payment = paymentInState($this, 'attente_fonds');
    $body = json_encode(webhookBody($payment, 'funds_received'));

    postRawWebhook($this, $body, null, (string) time())->assertUnauthorized();
});

it('refuse une signature invalide (401) sans rien modifier', function () {
    $payment = paymentInState($this, 'attente_fonds');
    $body = webhookBody($payment, 'funds_received');

    postSignedWebhook($this, $body, null, 'mauvais-secret')->assertUnauthorized();

    expect($payment->fresh()->status->value)->toBe('attente_fonds')
        ->and(WebhookEvent::count())->toBe(0);
});

it('refuse un horodatage trop ancien ou futur (401)', function () {
    $payment = paymentInState($this, 'attente_fonds');
    $body = webhookBody($payment, 'funds_received');

    postSignedWebhook($this, $body, time() - 400)->assertUnauthorized();
    postSignedWebhook($this, $body, time() + 400)->assertUnauthorized();
});

it('passe attente_fonds → sequestre sur funds_received et écrit le journal', function () {
    $payment = paymentInState($this, 'attente_fonds');

    postSignedWebhook($this, webhookBody($payment, 'funds_received'))->assertOk();

    expect($payment->fresh()->status->value)->toBe('sequestre');

    $entries = DB::table('ledger_entries')->where('payment_id', $payment->id)->get();
    expect($entries->count())->toBe(2)
        ->and($entries->firstWhere('direction', 'debit')->account)->toBe('client')
        ->and($entries->firstWhere('direction', 'credit')->account)->toBe('escrow')
        ->and($entries->firstWhere('direction', 'debit')->reason)->toBe('funds_received');
});

it('passe attente_fonds → echoue sur failed', function () {
    $payment = paymentInState($this, 'attente_fonds');

    postSignedWebhook($this, webhookBody($payment, 'failed'))->assertOk();

    expect($payment->fresh()->status->value)->toBe('echoue');
});

it('passe versement_envoye → attente_confirmation sur payout_sent avec échéance', function () {
    $payment = paymentInState($this, 'versement_envoye');
    expect($payment->fresh()->confirmation_deadline_at)->toBeNull();

    postSignedWebhook($this, webhookBody($payment, 'payout_sent'))->assertOk();

    $payment = $payment->fresh();
    expect($payment->status->value)->toBe('attente_confirmation')
        ->and($payment->confirmation_deadline_at)->not->toBeNull();
});

it('acquitte un webhook rejoué (même event_id) sans aucun effet', function () {
    $payment = paymentInState($this, 'attente_fonds');
    $body = webhookBody($payment, 'funds_received', 'evt-replay-1');

    postSignedWebhook($this, $body)->assertOk()->assertJsonPath('data.duplicate', false);
    expect($payment->fresh()->status->value)->toBe('sequestre');

    // Rejeu : même event_id, signature valide.
    postSignedWebhook($this, $body)->assertOk()->assertJsonPath('data.duplicate', true);

    expect(WebhookEvent::count())->toBe(1)
        ->and(DB::table('ledger_entries')->where('payment_id', $payment->id)->count())->toBe(2);
});

it('acquitte un événement valide pour une transition impossible sans changer le statut', function () {
    $payment = paymentInState($this, 'sequestre');

    // funds_received sur un paiement déjà en séquestre : impossible.
    $body = webhookBody($payment, 'funds_received');
    postSignedWebhook($this, $body)->assertOk();

    $payment = $payment->fresh();
    expect($payment->status->value)->toBe('sequestre');

    $event = WebhookEvent::where('event_id', $body['event_id'])->sole();
    expect($event->processed_at)->not->toBeNull()
        ->and($event->signature_valid)->toBeTrue();
});

it('acquitte un webhook pour un paiement inconnu (200, enregistré sans effet)', function () {
    $body = [
        'event_id' => 'evt-unknown-1',
        'type' => 'funds_received',
        'payload' => ['payment_id' => (string) Str::uuid(), 'amount_xof' => 1000],
    ];

    postSignedWebhook($this, $body)->assertOk();

    $event = WebhookEvent::sole();
    expect($event->payment_id)->toBeNull()
        ->and($event->processed_at)->not->toBeNull();
});

it('rejette un corps webhook malformé (422)', function () {
    paymentInState($this, 'attente_fonds');

    postSignedWebhook($this, ['event_id' => 'evt-x'])->assertUnprocessable();
    postSignedWebhook($this, ['event_id' => 'evt-x', 'type' => 'hack', 'payload' => []])->assertUnprocessable();
});
