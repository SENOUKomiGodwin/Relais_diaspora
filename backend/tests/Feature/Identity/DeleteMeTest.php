<?php

use App\Models\Payment;

/*
|--------------------------------------------------------------------------
| J7 — DELETE /me : anonymisation du compte (loi n° 2019-014)
|--------------------------------------------------------------------------
|
| Le compte reste en base (missions, historique, journal préservés)
| mais pseudo/e-mail/téléphone sont remplacés, le mot de passe
|.randomisé, les jetons Sanctum révoqués et le statut suspendu.
|
*/

it('anonymise le compte, révoque les jetons et conserve l\'historique', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'livree');

    $token = $client->createToken('api')->plainTextToken;
    $originalPseudo = $client->pseudo;
    $originalEmail = $client->email;
    $originalPhone = $client->phone;

    // Un paiement clôturé existe : le journal ne doit PAS bouger.
    $payment = Payment::create([
        'mission_id' => $mission->id,
        'payer_id' => $client->id,
        'amount_xof' => 8000,
        'status' => 'cloture',
        'idempotency_key' => 'del-'.bin2hex(random_bytes(4)),
    ]);

    $this->withHeader('Authorization', 'Bearer '.$token)
        ->deleteJson('/api/v1/me')
        ->assertOk()
        ->assertJsonPath('data.deleted', true);

    $fresh = $client->fresh();
    expect($fresh->pseudo)->not->toBe($originalPseudo)
        ->and($fresh->pseudo)->toStartWith('anon-')
        ->and($fresh->email)->not->toBe($originalEmail)
        ->and($fresh->phone)->not->toBe($originalPhone)
        ->and($fresh->status->value)->toBe('suspendu')
        ->and($fresh->otp_hash)->toBeNull();

    // Tous les jetons sont révoqués, y compris celui de la requête.
    expect($fresh->tokens()->count())->toBe(0);
    // Le guard mémoïse l'utilisateur résolu dans un même test
    // (RequestGuard) : on le réinitialise pour rejouer la requête.
    $this->app['auth']->forgetGuards();
    $this->withHeader('Authorization', 'Bearer '.$token)
        ->getJson('/api/v1/missions')
        ->assertUnauthorized();

    // L'historique est intact : mission et paiement toujours là.
    expect($mission->fresh())->not->toBeNull()
        ->and($payment->fresh()->status->value)->toBe('cloture');
});

it('empêche toute reconnexion après anonymisation', function () {
    $client = clientUser();
    $client->forceFill(['email' => 'future-delete@test.local'])->save();

    $this->actingAs($client, 'sanctum')
        ->deleteJson('/api/v1/me')
        ->assertOk();

    // L'email d'origine n'existe plus : impossible de viser le compte.
    $this->postJson('/api/v1/auth/login', [
        'email' => 'future-delete@test.local',
        'password' => 'peu-importe',
    ])->assertStatus(401);
});

it('refuse l\'anonymisation d\'un compte back-office (403)', function () {
    $backoffice = backofficeUser();
    $originalPseudo = $backoffice->pseudo;

    $this->actingAs($backoffice, 'sanctum')
        ->deleteJson('/api/v1/me')
        ->assertForbidden();

    expect($backoffice->fresh()->pseudo)->toBe($originalPseudo)
        ->and($backoffice->fresh()->email)->toBe($backoffice->email);
});
