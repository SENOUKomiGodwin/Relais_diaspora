<?php

use App\Domains\Requests\Application\Events\MissionStatusChanged;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Storage;

/*
|--------------------------------------------------------------------------
| J4PrivacyTest — confidentialité étendue aux routes et charges J4
|--------------------------------------------------------------------------
| Sur TOUTES les routes J4, pour plusieurs rôles : aucune clé ni
|valeur ne contient l'e-mail ou le téléphone d'un autre utilisateur,
|aucun code de remise hors de la réponse de génération, aucun
|chemin de fichier.
|--------------------------------------------------------------------------
*/

beforeEach(function () {
    Storage::fake('local');
});

it('ne fuit ni contact ni code ni chemin sur les routes J4', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $outsider = clientUser();
    $mission = makeMission($client, $provider, 'en_route');

    // Code actif pour tester validate.
    $code = $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/delivery-code")
        ->json('delivery_code');

    $routes = [
        ['GET', '/api/v1/missions'],
        ['GET', "/api/v1/missions/{$mission->id}"],
        ['GET', '/api/v1/missions?status=en_route'],
    ];

    $users = ['client' => $client, 'provider' => $provider, 'outsider' => $outsider];

    foreach ($routes as [$method, $uri]) {
        foreach ($users as $role => $user) {
            $response = $this->actingAs($user, 'sanctum')->getJson($uri);

            // Les tiers reçoivent 403 sur le détail : rien à vérifier.
            if ($response->status() === 403) {
                continue;
            }

            $response->assertOk();
            $payload = $response->json();

            assertNoContactFields($payload);
            expect(json_encode($payload))
                ->not->toContain($code)          // jamais le code de remise
                ->not->toContain('disk_path')    // jamais de chemin disque
                ->not->toContain('delivery_code_hash');
        }
    }
});

it('les réponses de steps, delivery-code et cancel sont propres', function () {
    Storage::fake('local');

    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider);

    // POST steps (multipart) — réponse 201.
    $stepResponse = $this->actingAs($provider, 'sanctum')
        ->post("/api/v1/missions/{$mission->id}/steps", ['status' => 'en_cours']);
    $stepResponse->assertCreated();
    assertNoContactFields($stepResponse->json());
    expect(json_encode($stepResponse->json()))->not->toContain('disk_path');

    // POST delivery-code — le code n'est QUE dans delivery_code.
    $mission->forceFill(['status' => 'en_route'])->save();
    $genResponse = $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/delivery-code")
        ->assertOk();
    $code = $genResponse->json('delivery_code');
    expect(json_encode($genResponse->json('data')))->not->toContain($code);

    // POST cancel sur une autre mission attribuée.
    $mission2 = makeMission(clientUser(), validatedProvider());
    $cancelResponse = $this->actingAs($mission2->client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission2->id}/cancel")
        ->assertOk();
    assertNoContactFields($cancelResponse->json());
});

it('la charge diffusée MissionStatusChanged est propre', function () {
    Event::fake([MissionStatusChanged::class]);
    Storage::fake('local');

    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider);

    $this->actingAs($provider, 'sanctum')
        ->post("/api/v1/missions/{$mission->id}/steps", [
            'status' => 'en_cours',
            'proofs' => [imageUpload()],
        ]);

    Event::assertDispatched(MissionStatusChanged::class, function (MissionStatusChanged $event) use ($client, $provider) {
        $payload = json_encode($event->broadcastWith());
        $stepPayload = json_encode($event->broadcastWith()['step'] ?? []);

        return ! str_contains($payload, $client->email)
            && ! str_contains($payload, $client->phone)
            && ! str_contains($payload, $provider->email)
            && ! str_contains($payload, $provider->phone)
            && ! str_contains($stepPayload, 'disk_path')
            && ! str_contains($payload, 'delivery_code');
    });
});
