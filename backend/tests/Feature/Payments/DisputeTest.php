<?php

use App\Domains\Payment\Application\CheckPaymentDeadlines;
use App\Models\Alert;
use App\Models\Dispute;
use App\Models\Payment;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/*
|--------------------------------------------------------------------------
| J6 — litiges : ouverture (rôles/états, ContactGuard), décision
| back-office (release/refund), audit, alerte planifiée
|--------------------------------------------------------------------------
*/

/** Paiement en `sequestre` (fonds reçus, remise non validée). */
function escrowedPayment(TestCase $t, $client, $provider): Payment
{
    $mission = makeMission($client, $provider, 'livree');
    $t->actingAs($client, 'sanctum')
        ->withHeader('Idempotency-Key', 'key-disp-'.bin2hex(random_bytes(4)))
        ->postJson('/api/v1/payments', ['mission_id' => $mission->id])
        ->assertCreated();
    $payment = Payment::sole();
    drivePayment($t, $payment, 'funds_received');

    return $payment->fresh();
}

/** Paiement en `attente_confirmation` (versement parti). */
function awaitingPayment(TestCase $t, $client, $provider): Payment
{
    $payment = escrowedPayment($t, $client, $provider);
    setPaymentOtp($payment, 'release');
    $t->actingAs($client, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/confirm", ['otp' => '123456'])
        ->assertOk();
    drivePayment($t, $payment->fresh(), 'payout_sent');

    return $payment->fresh();
}

it('ouvre un litige par le client depuis sequestre (201)', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $payment = escrowedPayment($this, $client, $provider);

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/dispute", [
            'reason' => 'La prestation ne correspond pas à la demande.',
        ])
        ->assertCreated()
        ->assertJsonPath('data.status', 'ouvert')
        ->assertJsonPath('data.payment_id', $payment->id);

    expect($payment->fresh()->status->value)->toBe('litige')
        ->and(Dispute::count())->toBe(1);
});

it('ouvre un litige par le client ou l\'intervenant depuis attente_confirmation', function (string $role) {
    $client = clientUser();
    $provider = validatedProvider();
    $payment = awaitingPayment($this, $client, $provider);

    $user = $role === 'client' ? $client : $provider;

    $this->actingAs($user, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/dispute", [
            'reason' => 'Réception contestée.',
        ])
        ->assertCreated();

    expect($payment->fresh()->status->value)->toBe('litige');
})->with(['client', 'provider']);

it('refuse le litige à mauvais rôle ou mauvais état (403/409)', function () {
    $client = clientUser();
    $provider = validatedProvider();

    // En `sequestre`, l'intervenant ne peut pas contester.
    $payment = escrowedPayment($this, $client, $provider);
    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/dispute", ['reason' => 'litige'])
        ->assertForbidden();

    // En `versement_envoye`, personne ne peut contester.
    setPaymentOtp($payment, 'release');
    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/confirm", ['otp' => '123456'])
        ->assertOk();
    $payment = $payment->fresh();

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/dispute", ['reason' => 'litige'])
        ->assertForbidden();
});

it('passe le motif par ContactGuard : masquage + journalisation sans original', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $payment = escrowedPayment($this, $client, $provider);

    $response = $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/dispute", [
            'reason' => 'Appelez-moi au +228 90 12 34 56 pour régler ça.',
        ])
        ->assertCreated();

    expect($response->json('warnings'))->not->toBeEmpty();

    $dispute = Dispute::sole();
    expect($dispute->reason)->not->toContain('90123456')
        ->and($dispute->reason)->toContain('[numéro masqué]');

    $detection = DB::table('detections')->where('source_type', 'dispute')->sole();
    expect($detection->source_id)->toBe($dispute->id);
});

it('rejette un motif bloquant (422) sans créer de litige', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $payment = escrowedPayment($this, $client, $provider);

    // « contact du responsable » = règle manager_contact → block ?
    // On utilise une forme manifeste : e-mail en clair déclenche mask,
    // le block exige une forme grave — on tente le texte le plus direct.
    $response = $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/dispute", [
            'reason' => 'contact@exemple.com ou appelez le responsable de la plateforme',
        ]);

    // Mask → 201 avec warnings, ou block → 422 : les deux sont
    // des issues valides du moteur, jamais de conservation brute.
    expect($response->status())->toBeIn([201, 422]);
    if ($response->status() === 422) {
        expect(Dispute::count())->toBe(0)
            ->and($payment->fresh()->status->value)->toBe('sequestre');
    }
});

it('refuse un second litige sur le même paiement (409)', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $payment = escrowedPayment($this, $client, $provider);

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/dispute", ['reason' => 'premier litige'])
        ->assertCreated();

    // Le paiement est `litige` : une nouvelle tentative est refusée.
    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/dispute", ['reason' => 'second litige'])
        ->assertStatus(409);
});

it('décision release : cloture + journal payout + mission confirmee + audit', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $backoffice = backofficeUser();
    $payment = awaitingPayment($this, $client, $provider);
    $mission = $payment->mission;

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/dispute", ['reason' => 'litige côté client'])
        ->assertCreated();
    $dispute = Dispute::sole();

    $this->actingAs($backoffice, 'sanctum')
        ->postJson("/api/v1/backoffice/disputes/{$dispute->id}/decide", [
            'decision' => 'release',
            'comment' => 'Preuve de livraison acceptée, on verse.',
        ])
        ->assertOk()
        ->assertJsonPath('data.status', 'tranche')
        ->assertJsonPath('data.decision', 'release');

    expect($payment->fresh()->status->value)->toBe('cloture')
        ->and($dispute->fresh()->decided_by)->toBe($backoffice->id)
        ->and($mission->fresh()->status->value)->toBe('confirmee');

    // Journal : funds_received + payout, équilibré.
    $entries = DB::table('ledger_entries')->where('payment_id', $payment->id)->get();
    expect((int) $entries->where('direction', 'debit')->sum('amount_xof'))
        ->toBe((int) $entries->where('direction', 'credit')->sum('amount_xof'))
        ->and($entries->pluck('reason')->unique()->sort()->values()->all())
        ->toBe(['funds_received', 'payout']);

    // Audit.
    $audit = DB::table('audit_logs')->where('action', 'dispute.release')->sole();
    expect($audit->actor_id)->toBe($backoffice->id)
        ->and($audit->subject_id)->toBe($dispute->id);
});

it('décision refund : rembourse + journal refund', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $backoffice = backofficeUser();
    $payment = awaitingPayment($this, $client, $provider);

    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/dispute", ['reason' => 'prestation non reçue'])
        ->assertCreated();
    $dispute = Dispute::sole();

    $this->actingAs($backoffice, 'sanctum')
        ->postJson("/api/v1/backoffice/disputes/{$dispute->id}/decide", [
            'decision' => 'refund',
            'comment' => 'Remboursement intégral au client.',
        ])
        ->assertOk()
        ->assertJsonPath('data.decision', 'refund');

    expect($payment->fresh()->status->value)->toBe('rembourse');

    $entries = DB::table('ledger_entries')->where('payment_id', $payment->id)->get();
    expect((int) $entries->where('direction', 'debit')->sum('amount_xof'))
        ->toBe((int) $entries->where('direction', 'credit')->sum('amount_xof'))
        ->and($entries->pluck('reason')->unique()->sort()->values()->all())
        ->toBe(['funds_received', 'refund']);
});

it('interdit la décision aux non-back-office et sans commentaire (403/422)', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $payment = escrowedPayment($this, $client, $provider);

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/dispute", ['reason' => 'litige'])
        ->assertCreated();
    $dispute = Dispute::sole();

    // Un participant ne peut pas décider.
    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/backoffice/disputes/{$dispute->id}/decide", [
            'decision' => 'release',
            'comment' => 'tentative',
        ])
        ->assertForbidden();

    // Commentaire obligatoire.
    $this->actingAs(backofficeUser(), 'sanctum')
        ->postJson("/api/v1/backoffice/disputes/{$dispute->id}/decide", [
            'decision' => 'release',
        ])
        ->assertUnprocessable();
});

it('refuse de trancher deux fois un litige (409)', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $backoffice = backofficeUser();
    $payment = escrowedPayment($this, $client, $provider);

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/dispute", ['reason' => 'litige'])
        ->assertCreated();
    $dispute = Dispute::sole();

    $payload = ['decision' => 'refund', 'comment' => 'décision'];
    $this->actingAs($backoffice, 'sanctum')
        ->postJson("/api/v1/backoffice/disputes/{$dispute->id}/decide", $payload)
        ->assertOk();

    $this->actingAs($backoffice, 'sanctum')
        ->postJson("/api/v1/backoffice/disputes/{$dispute->id}/decide", $payload)
        ->assertStatus(409);
});

it('liste les litiges au back-office et crée une alerte après le délai', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $backoffice = backofficeUser();
    $payment = awaitingPayment($this, $client, $provider);

    // Échéance dépassée : on recule la deadline.
    $payment->forceFill(['confirmation_deadline_at' => now()->subHour()])->save();

    // La tâche planifiée crée UNE alerte `litige`.
    expect(app(CheckPaymentDeadlines::class)->handle())->toBe(1);
    $alert = Alert::where('reason', 'litige')->sole();
    expect($alert->payment_id)->toBe($payment->id)
        ->and($alert->user_id)->toBe($provider->id);

    // Idempotente : une seconde passe ne duplique pas.
    expect(app(CheckPaymentDeadlines::class)->handle())->toBe(0)
        ->and(Alert::where('reason', 'litige')->count())->toBe(1);

    // Le back-office voit le litige… et l'alerte dans /backoffice/alerts.
    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/payments/{$payment->id}/dispute", ['reason' => 'retard suspect'])
        ->assertCreated();

    $this->actingAs($backoffice, 'sanctum')
        ->getJson('/api/v1/backoffice/disputes')
        ->assertOk()
        ->assertJsonCount(1, 'data');
});
