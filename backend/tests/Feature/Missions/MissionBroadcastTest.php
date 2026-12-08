<?php

use App\Domains\Requests\Application\Events\MissionStatusChanged;
use Illuminate\Support\Facades\Event;

/*
|--------------------------------------------------------------------------
| Temps réel — événement MissionStatusChanged et canal privé mission.{id}
|--------------------------------------------------------------------------
*/

it('diffuse MissionStatusChanged sur le canal privé mission.{id}', function () {
    Event::fake([MissionStatusChanged::class]);

    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider);

    $this->actingAs($provider, 'sanctum')
        ->post("/api/v1/missions/{$mission->id}/steps", ['status' => 'en_cours'])
        ->assertCreated();

    Event::assertDispatched(MissionStatusChanged::class, function (MissionStatusChanged $event) use ($mission) {
        $channels = collect($event->broadcastOn())->map->name->all();

        return $event->broadcastAs() === 'mission.status_changed'
            && in_array('private-mission.'.$mission->id, $channels, true)
            && $event->broadcastWith()['status'] === 'en_cours';
    });
});

it('la charge utile ne contient ni contact ni code de remise ni chemin de fichier', function () {
    Event::fake([MissionStatusChanged::class]);

    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'en_route');

    $code = $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/delivery-code")
        ->json('delivery_code');

    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/delivery-code/validate", ['code' => $code])
        ->assertOk();

    Event::assertDispatched(MissionStatusChanged::class, function (MissionStatusChanged $event) use ($client, $provider, $code) {
        $payload = json_encode($event->broadcastWith());

        return ! str_contains($payload, $code)
            && ! str_contains($payload, $client->email)
            && ! str_contains($payload, $client->phone)
            && ! str_contains($payload, $provider->email)
            && ! str_contains($payload, $provider->phone)
            && ! str_contains($payload, 'disk_path');
    });
});

it('autorise les participants au canal mission.{id} et refuse les tiers', function () {
    // Le driver de test est « null » : on force pusher le temps du
    // test pour exercer la vraie chaîne d'autorisation du endpoint
    // /broadcasting/auth (signature comprise, clés factices).
    // Les callbacks de canaux sont enregistrés par driver : on
    // recharge channels.php pour les poser sur le driver pusher.
    config(['broadcasting.default' => 'pusher']);
    config(['broadcasting.connections.pusher.key' => 'test-key']);
    config(['broadcasting.connections.pusher.secret' => 'test-secret']);
    config(['broadcasting.connections.pusher.app_id' => 'test-app']);
    require base_path('routes/channels.php');

    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider);
    $channel = 'private-mission.'.$mission->id;

    $payload = ['socket_id' => '1234.5678', 'channel_name' => $channel];

    $this->actingAs($client, 'sanctum')
        ->postJson('/api/v1/broadcasting/auth', $payload)
        ->assertOk();

    $this->actingAs($provider, 'sanctum')
        ->postJson('/api/v1/broadcasting/auth', $payload)
        ->assertOk();

    // Tiers : client lambda, back-office, intervenant lambda.
    $this->actingAs(clientUser(), 'sanctum')
        ->postJson('/api/v1/broadcasting/auth', $payload)
        ->assertForbidden();

    $this->actingAs(backofficeUser(), 'sanctum')
        ->postJson('/api/v1/broadcasting/auth', $payload)
        ->assertForbidden();
});

it('refuse l\'authentification de canal sans jeton (401)', function () {
    // Test séparé : actingAs persisterait sinon entre les requêtes.
    config(['broadcasting.default' => 'pusher']);
    config(['broadcasting.connections.pusher.key' => 'test-key']);
    config(['broadcasting.connections.pusher.secret' => 'test-secret']);
    config(['broadcasting.connections.pusher.app_id' => 'test-app']);
    require base_path('routes/channels.php');

    $mission = makeMission(clientUser(), validatedProvider());

    $this->postJson('/api/v1/broadcasting/auth', [
        'socket_id' => '1234.5678',
        'channel_name' => 'private-mission.'.$mission->id,
    ])->assertUnauthorized();
});
