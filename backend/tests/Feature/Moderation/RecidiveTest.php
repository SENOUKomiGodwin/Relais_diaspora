<?php

use App\Models\Alert;
use App\Models\Detection;

/*
|--------------------------------------------------------------------------
| J5 — récidive : detection.max_hits sur detection.window_days →
| restriction temporaire + alerte `recidive`, puis blocage des
// textes libres jusqu'à décision humaine du back-office.
|--------------------------------------------------------------------------
*/

it('restreint l’utilisateur au seuil de détections et crée l’alerte récidive', function () {
    $client = acceptChatPolicy(clientUser());
    $provider = acceptChatPolicy(validatedProvider());
    $mission = makeMission($client, $provider);

    // 3 détections (défaut detection.max_hits = 3) sur la fenêtre.
    foreach (['un', 'deux', 'trois'] as $i => $body) {
        $this->actingAs($client, 'sanctum')
            ->postJson("/api/v1/missions/{$mission->id}/messages", [
                'body' => "msg $i : appelez-moi au 90 12 34 5{$i}",
            ])
            ->assertCreated();
    }

    $client = $client->fresh();
    expect($client->status->value)->toBe('restreint')
        ->and($client->restricted_until)->not->toBeNull()
        ->and($client->isRestricted())->toBeTrue();

    $alert = Alert::where('reason', 'recidive')->sole();
    expect($alert->user_id)->toBe($client->id)
        ->and($alert->status->value)->toBe('ouverte');
});

it('interdit messages et textes libres à un utilisateur restreint (403)', function () {
    $client = acceptChatPolicy(clientUser());
    $client->forceFill([
        'status' => 'restreint',
        'restricted_until' => now()->addDays(3),
    ])->save();
    $provider = acceptChatPolicy(validatedProvider());
    $mission = makeMission($client, $provider);

    // Chat.
    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/messages", ['body' => 'bonjour'])
        ->assertForbidden();

    // Textes libres : nouvelle demande.
    $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', validPayloadFor('service'))
        ->assertForbidden();

    // … mais la lecture reste possible.
    $this->actingAs($client, 'sanctum')
        ->getJson("/api/v1/missions/{$mission->id}/messages")
        ->assertOk();
});

it('ne restreint pas en dessous du seuil', function () {
    $client = acceptChatPolicy(clientUser());
    $provider = acceptChatPolicy(validatedProvider());
    $mission = makeMission($client, $provider);

    // 2 détections < max_hits (3).
    foreach (['un', 'deux'] as $i => $body) {
        $this->actingAs($client, 'sanctum')
            ->postJson("/api/v1/missions/{$mission->id}/messages", [
                'body' => "msg $i : appelez-moi au 90 12 34 5{$i}",
            ])
            ->assertCreated();
    }

    $client = $client->fresh();
    expect($client->isRestricted())->toBeFalse()
        ->and(Alert::where('reason', 'recidive')->count())->toBe(0);
});

it('ne compte que la fenêtre de détection.window_days', function () {
    $client = acceptChatPolicy(clientUser());
    $provider = acceptChatPolicy(validatedProvider());
    $mission = makeMission($client, $provider);

    // 2 anciennes détections hors fenêtre (8 jours > 7).
    foreach ([1, 2] as $i) {
        $detection = Detection::create([
            'user_id' => $client->id,
            'source_type' => 'message',
            'score' => 70,
            'decision' => 'mask',
            'rules' => ['phone_number'],
        ]);
        $detection->forceFill(['created_at' => now()->subDays(8)])->save();
    }

    // 1 récente : total dans la fenêtre = 1 < 3 → pas de restriction.
    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/messages", [
            'body' => 'appelez-moi au 90 12 34 56',
        ])
        ->assertCreated();

    expect($client->fresh()->isRestricted())->toBeFalse();
});

it('relève la restriction quand restricted_until est passé', function () {
    $client = clientUser();
    $client->forceFill([
        'status' => 'restreint',
        'restricted_until' => now()->subDay(), // expirée hier
    ])->save();

    // Le statut reste 'restreint' (décision humaine) mais la
    // restriction automatique est levée : les écritures passent.
    expect($client->fresh()->isRestricted())->toBeFalse();
});
