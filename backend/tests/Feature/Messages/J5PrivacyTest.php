<?php

use App\Domains\Moderation\Application\SendMessage;

/*
|--------------------------------------------------------------------------
| CONFIDENTIALITÉ J5 — les routes du chat et du back-office des
// alertes respectent la règle absolue : jamais e-mail ni téléphone
// d'un autre utilisateur, même dans les erreurs.
|--------------------------------------------------------------------------
*/

it('aucune route J5 ne fuit e-mail ni téléphone, quel que soit le rôle', function () {
    $client = acceptChatPolicy(clientUser());
    $provider = acceptChatPolicy(validatedProvider());
    $mission = makeMission($client, $provider);

    // Une alerte réelle pour la liste back-office.
    $warnings = [];
    app(SendMessage::class)
        ->handle($mission, $client, 'Donne-moi le numéro du responsable', $warnings);

    $actors = [
        'client' => $client,
        'intervenant' => $provider,
        'back-office' => backofficeUser(),
    ];

    $endpoints = [
        'GET /missions/{id}/messages' => "/api/v1/missions/{$mission->id}/messages",
        'GET /backoffice/alerts' => '/api/v1/backoffice/alerts',
        'GET /me/chat-policy/accept (POST)' => '/api/v1/me/chat-policy/accept',
    ];

    foreach ($actors as $role => $actor) {
        foreach ($endpoints as $name => $url) {
            $method = str_contains($name, 'POST') ? 'postJson' : 'getJson';
            $response = $this->actingAs($actor, 'sanctum')->{$method}($url);

            // 403/404 sont des réponses normales selon le rôle :
            // on vérifie quand même leur charge.
            assertNoContactFields($response->json() ?? []);
        }
    }
});

it('la charge d’alerte ne contient ni texte inspecté ni coordonnées', function () {
    $client = acceptChatPolicy(clientUser());
    $provider = acceptChatPolicy(validatedProvider());
    $mission = makeMission($client, $provider);

    $warnings = [];
    app(SendMessage::class)
        ->handle($mission, $client, 'Donne-moi le numéro du responsable', $warnings);

    $responsable = backofficeUser();
    $response = $this->actingAs($responsable, 'sanctum')
        ->getJson('/api/v1/backoffice/alerts')
        ->assertOk();

    $payload = $response->json();
    // Aucun champ ne doit contenir le texte du message.
    expect(json_encode($payload))->not->toContain('responsable')
        ->and(json_encode($payload))->not->toContain('numéro');
    assertNoContactFields($payload);
});
