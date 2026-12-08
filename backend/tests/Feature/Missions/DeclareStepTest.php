<?php

use App\Domains\Requests\Application\Events\MissionStatusChanged;
use App\Domains\Requests\Domain\MissionStatus;
use App\Models\MissionStep;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Storage;

/*
|--------------------------------------------------------------------------
| POST /api/v1/missions/{id}/steps — déclaration d'étapes par l'intervenant
|--------------------------------------------------------------------------
*/

beforeEach(function () {
    Storage::fake('local');
});

it('l\'intervenant démarre la mission (attribuee → en_cours, 201)', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider);

    $response = $this->actingAs($provider, 'sanctum')
        ->post("/api/v1/missions/{$mission->id}/steps", [
            'status' => 'en_cours',
            'note' => 'Je pars au marché.',
        ])
        ->assertCreated();

    $response->assertJsonPath('data.status', 'en_cours')
        ->assertJsonPath('data.actor.id', $provider->id);

    expect($mission->fresh()->status)->toBe(MissionStatus::EnCours);
});

it('exige au moins une preuve pour preuve_deposee (422)', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'en_cours');

    $this->actingAs($provider, 'sanctum')
        ->post("/api/v1/missions/{$mission->id}/steps", ['status' => 'preuve_deposee'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('proofs');
});

it('accepte preuve_deposee avec une image et la joint à l\'étape', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'en_cours');

    $response = $this->actingAs($provider, 'sanctum')
        ->post("/api/v1/missions/{$mission->id}/steps", [
            'status' => 'preuve_deposee',
            'proofs' => [imageUpload()],
        ])
        ->assertCreated();

    $stepId = $response->json('data.id');
    $step = MissionStep::findOrFail($stepId);

    expect($step->files)->toHaveCount(1)
        ->and($mission->fresh()->status)->toBe(MissionStatus::PreuveDeposee);

    assertNoContactFields($response->json());
});

it('accepte jusqu\'à 5 preuves et refuse la 6e (422)', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'en_cours');

    $uploads = array_map(fn () => imageUpload(), range(1, 6));

    $this->actingAs($provider, 'sanctum')
        ->post("/api/v1/missions/{$mission->id}/steps", [
            'status' => 'preuve_deposee',
            'proofs' => array_slice($uploads, 0, 5),
        ])
        ->assertCreated();

    // Une nouvelle étape preuve_deposee ne peut pas être redéclarée
    // (statut déjà atteint) : on teste la limite sur une autre mission.
    $mission2 = makeMission(clientUser(), validatedProvider(), 'en_cours');

    $this->actingAs($provider, 'sanctum')
        ->post("/api/v1/missions/{$mission2->id}/steps", [
            'status' => 'preuve_deposee',
            'proofs' => $uploads,
        ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('proofs');
});

it('refuse les transitions interdites en 409', function (string $status, string $target) {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, $status);

    $this->actingAs($provider, 'sanctum')
        ->post("/api/v1/missions/{$mission->id}/steps", ['status' => $target])
        ->assertConflict();

    expect($mission->fresh()->status->value)->toBe($status);
})->with([
    'saut attribuée → livree' => ['attribuee', 'livree'],
    'saut attribuée → preuve_deposee' => ['attribuee', 'preuve_deposee'],
    'retour en_route → en_cours' => ['en_route', 'en_cours'],
    'état final annulée' => ['annulee', 'en_cours'],
    'annulation par étape (client seul)' => ['attribuee', 'annulee'],
]);

it('le client ne peut pas déclarer d\'étape (403)', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider);

    $this->actingAs($client, 'sanctum')
        ->post("/api/v1/missions/{$mission->id}/steps", ['status' => 'en_cours'])
        ->assertForbidden();
});

it('un tiers ne peut pas déclarer d\'étape (403)', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider);

    $this->actingAs(clientUser(), 'sanctum')
        ->post("/api/v1/missions/{$mission->id}/steps", ['status' => 'en_cours'])
        ->assertForbidden();
});

it('un intervenant non validé ne peut pas déclarer d\'étape (403)', function () {
    // Non participant de la mission : la policy refuse avant même
    // de regarder le statut de validation.
    $mission = makeMission(clientUser(), validatedProvider());

    $this->actingAs(pendingProvider(), 'sanctum')
        ->post("/api/v1/missions/{$mission->id}/steps", ['status' => 'en_cours'])
        ->assertForbidden();
});

it('l\'historique des étapes est en ajout seul', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider);

    $this->actingAs($provider, 'sanctum')
        ->post("/api/v1/missions/{$mission->id}/steps", ['status' => 'en_cours'])
        ->assertCreated();

    // Les deux étapes sont visibles dans le détail, dans l'ordre.
    $response = $this->actingAs($client, 'sanctum')
        ->getJson("/api/v1/missions/{$mission->id}")
        ->assertOk();

    $statuses = collect($response->json('data.steps'))->pluck('status')->all();
    expect($statuses)->toBe(['attribuee', 'en_cours']);

    // Aucune route de modification/suppression d'étape n'existe :
    // PATCH/DELETE sur steps → 405.
    $this->actingAs($provider, 'sanctum')
        ->patchJson("/api/v1/missions/{$mission->id}/steps", ['status' => 'livree'])
        ->assertStatus(405);
});

it('renvoie 404 pour un identifiant non-UUID', function () {
    $this->actingAs(validatedProvider(), 'sanctum')
        ->post('/api/v1/missions/pas-un-uuid/steps', ['status' => 'en_cours'])
        ->assertNotFound();
});

it('diffuse MissionStatusChanged après une transition', function () {
    Event::fake([
        MissionStatusChanged::class,
    ]);

    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider);

    $this->actingAs($provider, 'sanctum')
        ->post("/api/v1/missions/{$mission->id}/steps", ['status' => 'en_cours'])
        ->assertCreated();

    Event::assertDispatched(
        MissionStatusChanged::class,
        fn ($event) => $event->status === 'en_cours'
            && $event->step->mission_id === $mission->id,
    );
});
