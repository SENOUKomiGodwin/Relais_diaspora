<?php

use App\Domains\Requests\Domain\RequestStatus;
use App\Models\Offer;

/*
|--------------------------------------------------------------------------
| POST /api/v1/requests/{id}/offers — dépôt d'une offre
|--------------------------------------------------------------------------
*/

it('un intervenant validé dépose une offre (201)', function () {
    $request = makeRequest(clientUser());
    $provider = validatedProvider();

    $response = $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/offers", offerPayload())
        ->assertCreated();

    $response->assertJsonPath('data.price_xof', 10000)
        ->assertJsonPath('data.status', 'en_attente')
        ->assertJsonPath('data.provider.id', $provider->id);

    assertNoContactFields($response->json());
    expect(Offer::count())->toBe(1);
});

it('un client ne peut pas déposer d\'offre (403)', function () {
    $request = makeRequest(clientUser());

    $this->actingAs(clientUser(), 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/offers", offerPayload())
        ->assertForbidden();
});

it('un intervenant non validé ne peut pas déposer d\'offre (403)', function () {
    $request = makeRequest(clientUser());

    $this->actingAs(pendingProvider(), 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/offers", offerPayload())
        ->assertForbidden();
});

it('refuse une seconde offre du même intervenant sur la même demande (409)', function () {
    $request = makeRequest(clientUser());
    $provider = validatedProvider();

    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/offers", offerPayload())
        ->assertCreated();

    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/offers", offerPayload(12000))
        ->assertConflict();
});

it('refuse une offre sur une demande non publiée (409)', function (string $status) {
    $request = makeRequest(clientUser(), ['status' => $status]);
    $provider = validatedProvider();

    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/offers", offerPayload())
        ->assertConflict();
})->with([
    'attribuée' => [RequestStatus::Attribuee->value],
    'annulée' => [RequestStatus::Annulee->value],
    'clôturée' => [RequestStatus::Cloturee->value],
]);

it('refuse une offre au-dessus du budget_max_xof (422)', function () {
    $request = makeRequest(clientUser(), ['budget_max_xof' => 8000]);
    $provider = validatedProvider();

    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/offers", offerPayload(9000))
        ->assertUnprocessable()
        ->assertJsonValidationErrors('price_xof');
});

it('accepte une offre exactement au budget_max_xof', function () {
    $request = makeRequest(clientUser(), ['budget_max_xof' => 10000]);
    $provider = validatedProvider();

    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/offers", offerPayload(10000))
        ->assertCreated();
});

it('accepte une offre au-dessus du budget pour les types non-course (décision J4)', function (string $type) {
    // Le plafond budgétaire ne s'applique qu'aux courses : pour
    // service, maison et construction le budget est indicatif.
    $request = makeRequest(clientUser(), [
        'type' => $type,
        'budget_max_xof' => 8000,
        'details' => match ($type) {
            'service' => ['category' => 'ménage'],
            'maison' => [
                'period_start' => now()->addDay()->toIso8601String(),
                'period_end' => now()->addDays(10)->toIso8601String(),
            ],
            'construction' => ['work_type' => 'gros œuvre', 'quote_required' => false],
            default => ['pickup_place' => 'A', 'delivery_place' => 'B'],
        },
    ]);
    $provider = validatedProvider();

    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/offers", offerPayload(9000))
        ->assertCreated();
})->with(['service', 'maison', 'construction']);

it('valide les champs de l\'offre', function () {
    $request = makeRequest(clientUser());
    $provider = validatedProvider();

    // Prix nul
    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/offers", offerPayload(0))
        ->assertUnprocessable();

    // Délai nul
    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/requests/{$request->id}/offers", ['price_xof' => 5000, 'delay_hours' => 0])
        ->assertUnprocessable();
});
