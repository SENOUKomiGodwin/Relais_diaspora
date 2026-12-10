<?php

use App\Models\CallSession;
use Illuminate\Support\Str;

/*
|--------------------------------------------------------------------------
| J7 — webhook LiveKit : signature JWT + sha256 du corps
|--------------------------------------------------------------------------
|
| Format vérifié d'après livekit/protocol webhook/verifier.go :
| Authorization = JWT HS256 (iss = clé API, sha256 = base64 du
| SHA256 du corps brut). Signature invalide → 401 ; `room_finished`
| renseigne call_sessions.ended_at ; autres événements ignorés.
|
*/

function livekitRoomFinishedBody(string $roomName): array
{
    return [
        'event' => 'room_finished',
        'id' => 'EVT_'.Str::uuid(),
        'createdAt' => time(),
        'room' => ['sid' => 'RM_'.Str::random(10), 'name' => $roomName],
    ];
}

it('refuse un webhook sans jeton ou à signature invalide (401)', function () {
    $this->call('POST', '/api/v1/webhooks/livekit', [], [], [],
        ['CONTENT_TYPE' => 'application/webhook+json'], '{}')->assertUnauthorized();

    postLivekitWebhook($this, livekitRoomFinishedBody('room-x'), secret: 'mauvais-secret')
        ->assertUnauthorized();

    postLivekitWebhook($this, livekitRoomFinishedBody('room-x'), apiKey: 'mauvaise-cle')
        ->assertUnauthorized();

    // Corps altéré APRÈS signature : le sha256 ne correspond plus.
    $signed = livekitRoomFinishedBody('room-x');
    $rawSigned = (string) json_encode($signed);
    $now = time();
    $jwt = livekitJwt([
        'iss' => 'test-livekit-key',
        'exp' => $now + 300,
        'sha256' => base64_encode(hash('sha256', $rawSigned, true)),
    ]);
    $this->call('POST', '/api/v1/webhooks/livekit', [], [], [],
        ['CONTENT_TYPE' => 'application/webhook+json', 'HTTP_AUTHORIZATION' => $jwt],
        (string) json_encode(['event' => 'room_finished', 'room' => ['name' => 'autre']]))
        ->assertUnauthorized();
});

it('refuse un webhook sans claim sha256 ou expiré (401)', function () {
    postLivekitWebhook($this, livekitRoomFinishedBody('room-x'), omitSha256: true)
        ->assertUnauthorized();

    postLivekitWebhook($this, livekitRoomFinishedBody('room-x'), expiresIn: -3600)
        ->assertUnauthorized();
});

it('renseigne ended_at sur room_finished et ignore les autres événements', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider);

    $token = $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/call-token")
        ->assertOk()
        ->json('data');
    $session = CallSession::sole();
    expect($session->ended_at)->toBeNull();

    // Événement sans rapport : acquitté, aucun effet.
    postLivekitWebhook($this, [
        'event' => 'participant_joined',
        'room' => ['name' => $token['room']],
    ])->assertOk()->assertJsonPath('data.ignored', true);
    expect($session->fresh()->ended_at)->toBeNull();

    // room_finished : ended_at renseigné.
    postLivekitWebhook($this, livekitRoomFinishedBody($token['room']))
        ->assertOk()
        ->assertJsonPath('data.received', true);
    expect($session->fresh()->ended_at)->not->toBeNull();
});

it('acquitte un room_finished pour une salle inconnue sans erreur', function () {
    postLivekitWebhook($this, livekitRoomFinishedBody('salle-inconnue'))
        ->assertOk()
        ->assertJsonPath('data.received', true);
});
