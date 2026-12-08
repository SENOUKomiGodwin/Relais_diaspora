<?php

use App\Domains\Requests\Application\Events\MissionStatusChanged;
use App\Domains\Requests\Domain\MissionStatus;
use Illuminate\Support\Facades\Event;

/*
|--------------------------------------------------------------------------
| POST /api/v1/missions/{id}/cancel — annulation par le client
|--------------------------------------------------------------------------
*/

it('le client annule une mission attribuée (200 + étape)', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider);

    Event::fake([MissionStatusChanged::class]);

    $response = $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/cancel")
        ->assertOk()
        ->assertJsonPath('data.status', 'annulee');

    $fresh = $mission->fresh();
    expect($fresh->status)->toBe(MissionStatus::Annulee)
        ->and($fresh->cancelled_at)->not->toBeNull();

    // Étape annulee créée dans la même transaction.
    $step = $fresh->steps()->where('status', 'annulee')->sole();
    expect($step->actor_id)->toBe($client->id);

    Event::assertDispatched(
        MissionStatusChanged::class,
        fn ($event) => $event->status === 'annulee',
    );

    assertNoContactFields($response->json());
});

it('refuse l\'annulation hors attribuée (409)', function (string $status) {
    $client = clientUser();
    $mission = makeMission($client, validatedProvider(), $status);

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/cancel")
        ->assertConflict();

    expect($mission->fresh()->status->value)->toBe($status);
})->with(['en_cours', 'preuve_deposee', 'en_route', 'livree', 'annulee']);

it('l\'intervenant ne peut pas annuler (403)', function () {
    $provider = validatedProvider();
    $mission = makeMission(clientUser(), $provider);

    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/cancel")
        ->assertForbidden();
});

it('un tiers ne peut pas annuler (403)', function () {
    $mission = makeMission(clientUser(), validatedProvider());

    $this->actingAs(clientUser(), 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/cancel")
        ->assertForbidden();
});

it('sans jeton : 401', function () {
    $mission = makeMission(clientUser(), validatedProvider());

    $this->postJson("/api/v1/missions/{$mission->id}/cancel")->assertUnauthorized();
});
