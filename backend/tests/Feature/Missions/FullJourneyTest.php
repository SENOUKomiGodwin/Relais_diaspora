<?php

use App\Domains\Requests\Domain\MissionStatus;
use App\Models\Mission;
use App\Models\MissionStep;
use App\Models\Offer;
use Illuminate\Support\Facades\Storage;

/*
|--------------------------------------------------------------------------
| Parcours complet « course complète » : J3 + J4 de bout en bout
|--------------------------------------------------------------------------
*/

beforeEach(function () {
    Storage::fake('local');
});

it('mène une course de la publication à la livraison', function () {
    $client = clientUser();
    $provider = validatedProvider();

    // 1. Publication (J3)
    $request = $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/requests', validPayloadFor('course'))
        ->assertCreated()
        ->json('data.id');

    // 2. Offre + acceptation (J3)
    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/requests/{$request}/offers", offerPayload(15000))
        ->assertCreated();

    $offerId = Offer::sole()->id;
    $missionId = $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/requests/{$request}/offers/{$offerId}/accept")
        ->assertCreated()
        ->json('data.id');

    // 3. Étapes de l'intervenant (J4)
    $this->actingAs($provider, 'sanctum')
        ->post("/api/v1/missions/{$missionId}/steps", ['status' => 'en_cours', 'note' => 'Courses récupérées'])
        ->assertCreated();

    $proofStep = $this->actingAs($provider, 'sanctum')
        ->post("/api/v1/missions/{$missionId}/steps", [
            'status' => 'preuve_deposee',
            'note' => 'Reçu joint',
            'proofs' => [imageUpload('recu.jpg')],
        ])
        ->assertCreated()
        ->json('data.id');

    $this->actingAs($provider, 'sanctum')
        ->post("/api/v1/missions/{$missionId}/steps", ['status' => 'en_route'])
        ->assertCreated();

    // 4. Code de remise : génération par le client, saisie par l'intervenant
    $code = $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$missionId}/delivery-code")
        ->assertOk()
        ->json('delivery_code');

    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/missions/{$missionId}/delivery-code/validate", ['code' => $code])
        ->assertOk()
        ->assertJsonPath('data.status', 'livree');

    // 5. Vérifications finales : statut, delivered_at, historique.
    $mission = Mission::findOrFail($missionId);
    expect($mission->status)->toBe(MissionStatus::Livree)
        ->and($mission->delivered_at)->not->toBeNull()
        ->and($mission->delivery_code_hash)->toBeNull();

    $steps = $mission->steps()->orderBy('created_at')->get();
    expect($steps->pluck('status.value')->all())
        ->toBe(['attribuee', 'en_cours', 'preuve_deposee', 'en_route', 'livree']);

    // La preuve est bien rattachée à l'étape preuve_deposee.
    $proof = MissionStep::findOrFail($proofStep);
    expect($proof->files)->toHaveCount(1)
        ->and($proof->files->first()->kind)->toBe('receipt');

    // Le détail expose les étapes avec les identifiants de fichiers.
    $detail = $this->actingAs($client, 'sanctum')
        ->getJson("/api/v1/missions/{$missionId}")
        ->assertOk();

    $proofs = collect($detail->json('data.steps'))->firstWhere('status', 'preuve_deposee')['proofs'];
    expect($proofs)->toHaveCount(1)
        ->and($proofs[0])->toHaveKeys(['id', 'kind', 'mime_type', 'size_bytes']);

    assertNoContactFields($detail->json());
});
