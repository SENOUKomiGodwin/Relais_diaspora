<?php

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/*
|--------------------------------------------------------------------------
| ledger_entries : journal en ajout seul (ADR-004)
| Le trigger PostgreSQL refuse UPDATE et DELETE.
|--------------------------------------------------------------------------
|
| Pour satisfaire la clé étrangère `payment_id`, on construit la chaîne
| minimale users → requests → offers → missions → payments → ledger.
*/

function ledgerFixture(): string
{
    $clientId = (string) Str::uuid();
    $providerId = (string) Str::uuid();
    $now = now();

    DB::table('users')->insert([
        ['id' => $clientId, 'pseudo' => 'LedgerClient', 'email' => 'lc@test.dev',
            'phone' => '+22890000001', 'password' => 'x', 'role' => 'client',
            'status' => 'actif', 'consent_at' => $now,
            'created_at' => $now, 'updated_at' => $now],
        ['id' => $providerId, 'pseudo' => 'LedgerProvider', 'email' => 'lp@test.dev',
            'phone' => '+22890000002', 'password' => 'x', 'role' => 'intervenant',
            'status' => 'actif', 'consent_at' => $now,
            'created_at' => $now, 'updated_at' => $now],
    ]);

    $requestId = (string) Str::uuid();
    DB::table('requests')->insert([
        'id' => $requestId, 'client_id' => $clientId, 'type' => 'course',
        'title' => 'Course test', 'description' => 'desc',
        'location_public' => ' Lomé', 'status' => 'attribuee',
        'created_at' => $now, 'updated_at' => $now,
    ]);

    $offerId = (string) Str::uuid();
    DB::table('offers')->insert([
        'id' => $offerId, 'request_id' => $requestId, 'provider_id' => $providerId,
        'price_xof' => 5000, 'delay_hours' => 2, 'status' => 'acceptee',
        'created_at' => $now, 'updated_at' => $now,
    ]);

    $missionId = (string) Str::uuid();
    DB::table('missions')->insert([
        'id' => $missionId, 'request_id' => $requestId, 'offer_id' => $offerId,
        'client_id' => $clientId, 'provider_id' => $providerId,
        'status' => 'en_cours', 'created_at' => $now, 'updated_at' => $now,
    ]);

    $paymentId = (string) Str::uuid();
    DB::table('payments')->insert([
        'id' => $paymentId, 'mission_id' => $missionId, 'payer_id' => $clientId,
        'amount_xof' => 5000, 'status' => 'sequestre',
        'idempotency_key' => (string) Str::uuid(),
        'created_at' => $now, 'updated_at' => $now,
    ]);

    $entryId = (string) Str::uuid();
    DB::table('ledger_entries')->insert([
        'id' => $entryId, 'payment_id' => $paymentId, 'account' => 'escrow',
        'direction' => 'debit', 'amount_xof' => 5000, 'reason' => 'test',
        'created_at' => $now,
    ]);

    return $entryId;
}

it('accepte un INSERT dans ledger_entries', function () {
    $id = ledgerFixture();

    expect(DB::table('ledger_entries')->where('id', $id)->exists())->toBeTrue();
});

it('refuse un UPDATE sur ledger_entries', function () {
    $id = ledgerFixture();

    DB::table('ledger_entries')->where('id', $id)->update(['amount_xof' => 1]);
})->throws(QueryException::class);

it('refuse un DELETE sur ledger_entries', function () {
    $id = ledgerFixture();

    DB::table('ledger_entries')->where('id', $id)->delete();
})->throws(QueryException::class);
