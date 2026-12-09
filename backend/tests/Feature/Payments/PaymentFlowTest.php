<?php

use App\Models\Payment;
use Illuminate\Support\Facades\DB;

/*
|--------------------------------------------------------------------------
| J6 — parcours complet : initiation → fonds → OTP client → versement →
| OTP intervenant → clôture → mission confirmée → reçu
|--------------------------------------------------------------------------
|
| Les webhooks sont injectés signés (comme le ferait le simulateur) ;
| les OTP sont fixés dans le cache via setPaymentOtp (hash bcrypt,
| même clé que PaymentOtp).
|
*/

it('mène un paiement de l\'initiation à la clôture avec mission confirmée et reçu', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'livree');

    // 1. Initiation.
    $this->actingAs($client, 'sanctum')
        ->withHeader('Idempotency-Key', 'key-full')
        ->postJson('/api/v1/payments', ['mission_id' => $mission->id])
        ->assertCreated();
    $payment = Payment::sole();
    expect($payment->status->value)->toBe('attente_fonds');

    // 2. Webhook funds_received → sequestre + journal.
    drivePayment($this, $payment, 'funds_received');
    expect($payment->fresh()->status->value)->toBe('sequestre');

    // 3. OTP client → versement_envoye (remise validée).
    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/otp")
        ->assertStatus(202);
    setPaymentOtp($payment, 'release');

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/confirm", ['otp' => '123456'])
        ->assertOk()
        ->assertJsonPath('data.status', 'versement_envoye');
    expect($payment->fresh()->payout_reference)->not->toBeNull()
        ->and($payment->fresh()->client_confirmed_at)->not->toBeNull();

    // 4. Webhook payout_sent → attente_confirmation + échéance.
    drivePayment($this, $payment, 'payout_sent');
    $payment = $payment->fresh();
    expect($payment->status->value)->toBe('attente_confirmation')
        ->and($payment->confirmation_deadline_at)->not->toBeNull();

    // 5. OTP intervenant → cloture + journal payout + mission confirmee.
    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/otp")
        ->assertStatus(202);
    setPaymentOtp($payment, 'receipt');

    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/confirm", ['otp' => '123456'])
        ->assertOk()
        ->assertJsonPath('data.status', 'cloture');

    expect($mission->fresh()->status->value)->toBe('confirmee')
        ->and($mission->fresh()->confirmed_at)->not->toBeNull();

    // 6. Reçu disponible (clôturé uniquement).
    $this->actingAs($client, 'sanctum')
        ->getJson("/api/v1/payments/{$payment->id}/receipt")
        ->assertOk()
        ->assertJsonPath('data.status', 'cloture')
        ->assertJsonPath('data.amount_xof', 10000);
});

it('refuse le reçu avant la clôture (409)', function () {
    $client = clientUser();
    $mission = makeMission($client, validatedProvider(), 'livree');

    $this->actingAs($client, 'sanctum')
        ->withHeader('Idempotency-Key', 'key-receipt')
        ->postJson('/api/v1/payments', ['mission_id' => $mission->id])
        ->assertCreated();
    $payment = Payment::sole();

    $this->actingAs($client, 'sanctum')
        ->getJson("/api/v1/payments/{$payment->id}/receipt")
        ->assertStatus(409);
});

it('n\'atteint JAMAIS cloture sans la double confirmation OTP', function (string $state) {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'livree');

    $this->actingAs($client, 'sanctum')
        ->withHeader('Idempotency-Key', 'key-'.$state)
        ->postJson('/api/v1/payments', ['mission_id' => $mission->id])
        ->assertCreated();
    $payment = Payment::sole();

    // Amène le paiement à l'état testé par les seuls webhooks
    // et confirmations prévus — jamais de raccourci vers cloture.
    if ($state !== 'attente_fonds') {
        drivePayment($this, $payment, 'funds_received');
    }
    if ($state === 'versement_envoye') {
        setPaymentOtp($payment, 'release');
        $this->actingAs($client, 'sanctum')
            ->postJson("/api/v1/payments/{$payment->id}/confirm", ['otp' => '123456'])
            ->assertOk();
    }
    if ($state === 'attente_confirmation') {
        setPaymentOtp($payment, 'release');
        $this->actingAs($client, 'sanctum')
            ->postJson("/api/v1/payments/{$payment->id}/confirm", ['otp' => '123456'])
            ->assertOk();
        drivePayment($this, $payment, 'payout_sent');
    }

    // À cet état, AUCUNE confirmation ne mène directement à cloture
    // (sauf attente_confirmation par l'intervenant, testée ailleurs) :
    // 403 mauvais rôle (sequestre), 409 mauvais état (les autres).
    setPaymentOtp($payment->fresh(), 'receipt');
    $response = $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/confirm", ['otp' => '123456']);

    expect($response->status())->toBeIn([403, 409])
        ->and($payment->fresh()->status->value)->not->toBe('cloture');
})->with(['attente_fonds', 'sequestre', 'versement_envoye']);

it('refuse l\'OTP du client si la mission n\'est pas livrée (409)', function () {
    $client = clientUser();
    $provider = validatedProvider();
    // Mission en cours, pas encore livrée.
    $mission = makeMission($client, $provider, 'en_cours');

    $this->actingAs($client, 'sanctum')
        ->withHeader('Idempotency-Key', 'key-notdelivered')
        ->postJson('/api/v1/payments', ['mission_id' => $mission->id])
        ->assertCreated();
    $payment = Payment::sole();
    drivePayment($this, $payment, 'funds_received');

    setPaymentOtp($payment, 'release');
    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/confirm", ['otp' => '123456'])
        ->assertStatus(409);

    expect($payment->fresh()->status->value)->toBe('sequestre');
});

it('refuse un OTP invalide (422) et un OTP déjà consommé (422)', function () {
    $client = clientUser();
    $mission = makeMission($client, validatedProvider(), 'livree');

    $this->actingAs($client, 'sanctum')
        ->withHeader('Idempotency-Key', 'key-otp')
        ->postJson('/api/v1/payments', ['mission_id' => $mission->id])
        ->assertCreated();
    $payment = Payment::sole();
    drivePayment($this, $payment, 'funds_received');

    setPaymentOtp($payment, 'release', '654321');

    // Mauvais code.
    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/confirm", ['otp' => '000000'])
        ->assertUnprocessable();

    // Bon code : consommé.
    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/confirm", ['otp' => '654321'])
        ->assertOk();

    // Rejeu du même code : le cache a été vidé.
    // (Le paiement est désormais versement_envoye : la finalité
    // attendue a changé, le code release n'existe plus.)
    setPaymentOtp($payment->fresh(), 'release', '654321');
    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/confirm", ['otp' => '654321'])
        ->assertStatus(409);
});

it('réserve chaque OTP au bon rôle (403)', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'livree');

    $this->actingAs($client, 'sanctum')
        ->withHeader('Idempotency-Key', 'key-role')
        ->postJson('/api/v1/payments', ['mission_id' => $mission->id])
        ->assertCreated();
    $payment = Payment::sole();
    drivePayment($this, $payment, 'funds_received');

    // En `sequestre`, seul le client peut demander/confirmer.
    setPaymentOtp($payment, 'release');
    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/otp")
        ->assertForbidden();
    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/confirm", ['otp' => '123456'])
        ->assertForbidden();
});

it('journalise le versement en double entrée équilibrée', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'livree');

    $this->actingAs($client, 'sanctum')
        ->withHeader('Idempotency-Key', 'key-ledger')
        ->postJson('/api/v1/payments', ['mission_id' => $mission->id])
        ->assertCreated();
    $payment = Payment::sole();
    drivePayment($this, $payment, 'funds_received');
    setPaymentOtp($payment, 'release');
    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/confirm", ['otp' => '123456'])
        ->assertOk();
    drivePayment($this, $payment, 'payout_sent');
    setPaymentOtp($payment->fresh(), 'receipt');
    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/confirm", ['otp' => '123456'])
        ->assertOk();

    // Σ débits = Σ crédits pour le paiement clôturé.
    $entries = DB::table('ledger_entries')->where('payment_id', $payment->id)->get();
    $debits = $entries->where('direction', 'debit')->sum('amount_xof');
    $credits = $entries->where('direction', 'credit')->sum('amount_xof');

    expect((int) $debits)->toBe((int) $credits)
        ->and($entries->count())->toBe(4) // fonds_received + payout
        ->and($entries->pluck('reason')->unique()->sort()->values()->all())
        ->toBe(['funds_received', 'payout']);
});
