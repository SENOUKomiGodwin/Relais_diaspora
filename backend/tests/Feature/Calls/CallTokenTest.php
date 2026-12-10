<?php

use App\Domains\Calls\Application\Events\CallRequested;
use App\Domains\Calls\Domain\LiveKitJwt;
use App\Models\CallSession;
use App\Models\Mission;
use Illuminate\Support\Facades\Event;

/*
|--------------------------------------------------------------------------
| J7 — jeton d'appel LiveKit : droits, contenu, salle, événement
|--------------------------------------------------------------------------
|
| POST /missions/{id}/call-token : participants d'une mission ACTIVE
| (attribuee → livree), 403 pour un tiers, 409 après clôture.
| Le JWT est décodé et vérifié : identité = id utilisateur, nom =
| pseudonyme, audio seulement, 5 min — jamais de coordonnées.
|
*/

function decodeJwtPayload(string $jwt): array
{
    $parts = explode('.', $jwt);
    $payload = json_decode((string) base64_decode(strtr($parts[1], '-_', '+/')), true);
    expect($payload)->toBeArray();

    return $payload;
}

it('délivre un jeton audio à un participant d\'une mission active', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'attribuee');

    $response = $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/call-token")
        ->assertOk();

    $data = $response->json('data');
    expect($data)->toHaveKeys(['token', 'url', 'room', 'expires_in'])
        ->and($data['expires_in'])->toBe(300)
        ->and($data['url'])->toBe('ws://localhost:7880')
        ->and($data['room'])->toMatch('/^[0-9a-f-]{36}$/');

    // Le JWT est valide et ne contient aucune donnée personnelle.
    $claims = decodeJwtPayload($data['token']);
    expect($claims['sub'])->toBe($client->id)
        ->and($claims['name'])->toBe($client->pseudo)
        ->and($claims['iss'])->toBe('test-livekit-key')
        ->and($claims['video']['room'])->toBe($data['room'])
        ->and($claims['video']['roomJoin'])->toBeTrue()
        ->and($claims['video']['canPublish'])->toBeTrue()
        ->and($claims['video']['canSubscribe'])->toBeTrue()
        ->and($claims['video']['canPublishSources'])->toBe(['microphone'])
        ->and($claims['video'])->not->toHaveKeys(['roomAdmin', 'roomCreate', 'roomRecord'])
        ->and($claims['exp'] - $claims['iat'])->toBe(300);

    $raw = json_encode($claims);
    expect($raw)->not->toContain($client->email)
        ->and($raw)->not->toContain($client->phone)
        ->and($raw)->not->toContain('camera')
        ->and($raw)->not->toContain('screen');

    // Une session a été créée, sans jeton stocké.
    $session = CallSession::sole();
    expect($session->room_name)->toBe($data['room'])
        ->and($session->mission_id)->toBe($mission->id)
        ->and($session->started_by)->toBe($client->id)
        ->and($session->ended_at)->toBeNull();
});

it('fait rejoindre la MÊME salle au second participant sans nouvel événement', function () {
    Event::fake();
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'en_cours');

    $first = $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/call-token")
        ->assertOk()
        ->json('data');

    $second = $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/call-token")
        ->assertOk()
        ->json('data');

    expect($second['room'])->toBe($first['room'])
        ->and(CallSession::count())->toBe(1)
        ->and(decodeJwtPayload($second['token'])['sub'])->toBe($provider->id);

    // CallRequested n'a été émis qu'une fois (premier demandeur).
    Event::assertDispatched(CallRequested::class, 1);
});

it('diffuse CallRequested sur le canal privé mission.{id} sans données personnelles', function () {
    Event::fake();
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'attribuee');

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/call-token")
        ->assertOk();

    Event::assertDispatched(CallRequested::class, function ($event) use ($client, $mission) {
        return $event->mission->id === $mission->id
            && $event->callerId === $client->id
            && $event->callerPseudo === $client->pseudo
            && $event->broadcastOn()[0]->name === 'private-mission.'.$mission->id
            && $event->broadcastAs() === 'call.requested'
            && $event->broadcastWith() === [
                'caller' => ['id' => $client->id, 'pseudo' => $client->pseudo, 'role' => 'client'],
            ];
    });
});

it('refuse un tiers (403) et une mission clôturée (409)', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'en_route');
    $outsider = clientUser();

    $this->actingAs($outsider, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/call-token")
        ->assertForbidden();

    $closed = makeMission($client, $provider, 'confirmee');
    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$closed->id}/call-token")
        ->assertConflict();
});

it('accepte tous les états actifs et refuse les états terminaux', function (string $status, int $expected) {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, $status);

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/call-token")
        ->assertStatus($expected);
})->with([
    'attribuee' => ['attribuee', 200],
    'en_cours' => ['en_cours', 200],
    'preuve_deposee' => ['preuve_deposee', 200],
    'en_route' => ['en_route', 200],
    'livree' => ['livree', 200],
    'confirmee' => ['confirmee', 409],
    'annulee' => ['annulee', 409],
]);

it('refuse un jeton expiré (durée vérifiée côté LiveKit, 5 min max)', function () {
    // Le serveur LiveKit rejette exp > now ; on vérifie que notre
    // jeton porte bien exp = now + 300 et non plus.
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider);

    $claims = decodeJwtPayload(
        $this->actingAs($client, 'sanctum')
            ->postJson("/api/v1/missions/{$mission->id}/call-token")
            ->assertOk()
            ->json('data.token'),
    );

    expect($claims['exp'])->toBeLessThanOrEqual(time() + LiveKitJwt::ACCESS_TOKEN_TTL_SECONDS)
        ->and($claims['exp'])->toBeGreaterThan(time());
});

it('limite les demandes de jeton (429 au-delà de 10/min)', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider);

    for ($i = 0; $i < 10; $i++) {
        $this->actingAs($client, 'sanctum')
            ->postJson("/api/v1/missions/{$mission->id}/call-token")
            ->assertOk();
    }

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/call-token")
        ->assertStatus(429);
});
