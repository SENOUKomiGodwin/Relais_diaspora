<?php

use App\Domains\Requests\Domain\RequestStatus;
use App\Models\Mission;

/*
|--------------------------------------------------------------------------
| TEST DE CONFIDENTIALITÉ J3 — sur toutes les routes du moteur de
| demandes, pour plusieurs rôles, aucune clé ni valeur de la réponse
// ne contient l'e-mail ni le téléphone d'un autre utilisateur.
|--------------------------------------------------------------------------
*/

function confidentialScenario(): array
{
    $client = clientUser();
    $providerA = validatedProvider();
    $providerB = validatedProvider();
    $backoffice = backofficeUser();

    $request = makeRequest($client, [
        'type' => 'maison',
        'title' => 'Gardiennage',
        'address_private' => 'ADRESSE_SECRETE',
        'details' => [
            'period_start' => now()->addDay()->toIso8601String(),
            'period_end' => now()->addDays(5)->toIso8601String(),
        ],
    ]);

    $offerA = makeOffer($request, $providerA, ['status' => 'acceptee']);
    makeOffer($request, $providerB, ['status' => 'refusee']);
    $request->update(['status' => RequestStatus::Attribuee->value]);

    $mission = Mission::create([
        'request_id' => $request->id,
        'offer_id' => $offerA->id,
        'client_id' => $client->id,
        'provider_id' => $providerA->id,
        'status' => 'attribuee',
    ]);

    return [$client, $providerA, $providerB, $backoffice, $request, $mission];
}

it('aucune route J3 ne fuit e-mail ni téléphone, quel que soit le rôle', function () {
    [$client, $providerA, $providerB, $backoffice, $request, $mission] = confidentialScenario();

    $actors = [
        'client auteur' => $client,
        'intervenant retenu' => $providerA,
        'intervenant non retenu' => $providerB,
        'back-office' => $backoffice,
    ];

    $endpoints = [
        'GET /requests' => '/api/v1/requests',
        'GET /requests/{id}' => "/api/v1/requests/{$request->id}",
        'GET /requests/{id}/offers' => "/api/v1/requests/{$request->id}/offers",
        'GET /missions/{id}' => "/api/v1/missions/{$mission->id}",
    ];

    foreach ($actors as $role => $actor) {
        foreach ($endpoints as $name => $url) {
            $response = $this->actingAs($actor, 'sanctum')->getJson($url);

            // 403 et 404 sont des réponses normales selon le rôle :
            // on vérifie quand même leur charge (message d'erreur).
            if ($response->status() >= 400) {
                assertNoContactFields($response->json() ?? []);

                continue;
            }

            assertNoContactFields($response->json());
        }
    }
});
