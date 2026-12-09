<?php

use App\Domains\Moderation\Application\Events\MessageSent;
use App\Models\Detection;
use App\Models\Message;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;

/*
|--------------------------------------------------------------------------
| J5 — chat de mission : POST/GET /missions/{id}/messages
|--------------------------------------------------------------------------
*/

it('refuse les messages sans jeton (401)', function () {
    $mission = makeMission(clientUser(), validatedProvider());

    $this->postJson("/api/v1/missions/{$mission->id}/messages", ['body' => 'bonjour'])
        ->assertUnauthorized();
});

it('réserve le chat aux deux participants (403 pour un tiers)', function () {
    $mission = makeMission(clientUser(), validatedProvider());
    $outsider = acceptChatPolicy(clientUser());

    $this->actingAs($outsider, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/messages", ['body' => 'bonjour'])
        ->assertForbidden();

    $this->actingAs($outsider, 'sanctum')
        ->getJson("/api/v1/missions/{$mission->id}/messages")
        ->assertForbidden();
});

it('exige l’acceptation de la politique chat avant le premier message (428)', function () {
    $client = clientUser(); // chat_policy_accepted_at = null
    $provider = acceptChatPolicy(validatedProvider());
    $mission = makeMission($client, $provider);

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/messages", ['body' => 'bonjour'])
        ->assertStatus(428);

    // L'intervenant, lui, a accepté : son message passe.
    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/messages", ['body' => 'bonjour'])
        ->assertCreated();
});

it('accepte la politique chat de façon idempotente', function () {
    $user = clientUser();

    $this->actingAs($user, 'sanctum')
        ->postJson('/api/v1/me/chat-policy/accept')
        ->assertOk()
        ->assertJsonPath('user.id', $user->id);

    expect($user->fresh()->chat_policy_accepted_at)->not->toBeNull();

    $first = $user->fresh()->chat_policy_accepted_at;
    $this->actingAs($user, 'sanctum')
        ->postJson('/api/v1/me/chat-policy/accept')
        ->assertOk();

    // Idempotent : pas d'erreur, horodatage mis à jour ou identique.
    expect($user->fresh()->chat_policy_accepted_at)->not->toBeNull();
});

it('envoie un message et le retrouve dans l’historique chronologique', function () {
    $client = acceptChatPolicy(clientUser());
    $provider = acceptChatPolicy(validatedProvider());
    $mission = makeMission($client, $provider);

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/messages", ['body' => 'Bonjour, je suis prêt.'])
        ->assertCreated()
        ->assertJsonPath('data.body', 'Bonjour, je suis prêt.')
        ->assertJsonPath('data.was_masked', false);

    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/messages", ['body' => 'Parfait, j’arrive.'])
        ->assertCreated();

    $response = $this->actingAs($client, 'sanctum')
        ->getJson("/api/v1/missions/{$mission->id}/messages")
        ->assertOk();

    $bodies = collect($response->json('data'))->pluck('body')->all();
    expect($bodies)->toBe(['Bonjour, je suis prêt.', 'Parfait, j’arrive.']);
});

it('masque un numéro de téléphone à l’envoi et le stocke masqué', function () {
    $client = acceptChatPolicy(clientUser());
    $provider = acceptChatPolicy(validatedProvider());
    $mission = makeMission($client, $provider);

    $response = $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/messages", [
            'body' => 'Appelle-moi au 90 12 34 56 pour confirmer',
        ])
        ->assertCreated()
        ->assertJsonPath('data.was_masked', true);

    $stored = Message::findOrFail($response->json('data.id'));
    expect($stored->was_masked)->toBeTrue()
        ->and($stored->detection_id)->not->toBeNull()
        ->and($stored->body)->not->toContain('90 12 34 56')
        ->and($stored->body)->toContain('Appelle-moi');

    // warnings présent dans la réponse.
    expect($response->json('warnings'))->toBeArray()->not->toBeEmpty();

    // Le texte ORIGINAL n'existe nulle part en base.
    expect(DB::table('messages')->where('body', 'like', '%90 12 34 56%')->count())->toBe(0);
    expect(Detection::count())->toBe(1);
});

it('rejette en 422 un message à plusieurs vecteurs de contact (block)', function () {
    $client = acceptChatPolicy(clientUser());
    $provider = acceptChatPolicy(validatedProvider());
    $mission = makeMission($client, $provider);

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/messages", [
            'body' => 'Donne-moi le numéro du responsable : 90 12 34 56',
        ])
        ->assertStatus(422)
        ->assertJsonValidationErrors('body');

    // Aucun message stocké, mais la tentative est journalisée.
    expect(Message::count())->toBe(0);
    $detection = Detection::sole();
    expect($detection->decision->value)->toBe('block');
});

it('ferme le chat en écriture après confirmee ou annulee (409)', function (string $status) {
    $client = acceptChatPolicy(clientUser());
    $provider = acceptChatPolicy(validatedProvider());
    $mission = makeMission($client, $provider, $status);

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/messages", ['body' => 'encore là ?'])
        ->assertStatus(409);
})->with(['confirmee', 'annulee']);

it('laisse le chat lisible après clôture', function (string $status) {
    $client = acceptChatPolicy(clientUser());
    $provider = acceptChatPolicy(validatedProvider());
    $mission = makeMission($client, $provider);
    Message::create([
        'mission_id' => $mission->id,
        'sender_id' => $client->id,
        'body' => 'message ancien',
        'was_masked' => false,
    ]);
    $mission->forceFill(['status' => $status])->save();

    $this->actingAs($client, 'sanctum')
        ->getJson("/api/v1/missions/{$mission->id}/messages")
        ->assertOk()
        ->assertJsonCount(1, 'data');
})->with(['confirmee', 'annulee']);

it('borne le corps à 2000 caractères (422)', function () {
    $client = acceptChatPolicy(clientUser());
    $provider = acceptChatPolicy(validatedProvider());
    $mission = makeMission($client, $provider);

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/messages", ['body' => str_repeat('a', 2001)])
        ->assertStatus(422)
        ->assertJsonValidationErrors('body');
});

it('limite à 30 messages par minute et par utilisateur (429)', function () {
    $client = acceptChatPolicy(clientUser());
    $provider = acceptChatPolicy(validatedProvider());
    $mission = makeMission($client, $provider);

    // Corps sans chiffres : sinon le moteur pourrait les
    // reconstituer en « numéro découpé » via le contexte.
    for ($i = 0; $i < 30; $i++) {
        $this->actingAs($client, 'sanctum')
            ->postJson("/api/v1/missions/{$mission->id}/messages", ['body' => 'message de test'])
            ->assertCreated();
    }

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/messages", ['body' => 'un de trop'])
        ->assertStatus(429);
});

it('diffuse MessageSent sur le canal privé mission.{id} après envoi', function () {
    Event::fake([MessageSent::class]);

    $client = acceptChatPolicy(clientUser());
    $provider = acceptChatPolicy(validatedProvider());
    $mission = makeMission($client, $provider);

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/messages", [
            'body' => 'Appelle-moi au 90 12 34 56',
        ])
        ->assertCreated();

    Event::assertDispatched(MessageSent::class, function (MessageSent $event) use ($mission, $client) {
        $channels = collect($event->broadcastOn())->map->name->all();
        $payload = $event->broadcastWith();

        // Corps masqué dans la charge, expéditeur en vue publique,
        // jamais le texte original ni de coordonnées.
        return $event->broadcastAs() === 'message.sent'
            && in_array('private-mission.'.$mission->id, $channels, true)
            && $payload['sender']['id'] === $client->id
            && $payload['was_masked'] === true
            && ! str_contains($payload['body'], '90 12 34 56')
            && ! isset($payload['sender']['email'], $payload['sender']['phone']);
    });
});
