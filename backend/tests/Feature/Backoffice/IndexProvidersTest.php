<?php

use App\Domains\Identity\Domain\ProviderValidationStatus;
use App\Models\User;

/*
|--------------------------------------------------------------------------
| GET /api/v1/backoffice/providers — file des intervenants à valider
|--------------------------------------------------------------------------
|
| Réservée responsable/admin. Liste paginée, filtre
| `validation_status` (défaut `en_attente`). Jamais d'e-mail ni de
| téléphone dans les éléments.
|
*/

it('refuse l\'accès aux clients et aux intervenants', function () {
    $this->actingAs(clientUser(), 'sanctum')
        ->getJson('/api/v1/backoffice/providers')
        ->assertForbidden();

    $this->actingAs(validatedProvider(), 'sanctum')
        ->getJson('/api/v1/backoffice/providers')
        ->assertForbidden();

    $this->actingAs(pendingProvider(), 'sanctum')
        ->getJson('/api/v1/backoffice/providers')
        ->assertForbidden();
});

it('liste par défaut les intervenants en attente uniquement', function () {
    $pending = pendingProvider();
    $validated = validatedProvider();
    $refused = User::factory()->intervenant()->create();
    $refused->providerProfile()->create([
        'kind' => 'livreur',
        'validation_status' => ProviderValidationStatus::Refuse->value,
    ]);

    // Bruit : un client ne doit jamais apparaître dans la liste.
    clientUser();

    $response = $this->actingAs(backofficeUser(), 'sanctum')
        ->getJson('/api/v1/backoffice/providers')
        ->assertOk();

    $data = $response->json('data');

    expect($data)->toHaveCount(1)
        ->and($data[0]['id'])->toBe($pending->id)
        ->and($data[0]['pseudo'])->toBe($pending->pseudo)
        ->and($data[0]['role'])->toBe('intervenant')
        ->and($data[0]['kind'])->toBe('prestataire')
        ->and($data[0]['validation_status'])->toBe('en_attente')
        ->and($data[0])->toHaveKey('created_at');

    expect(collect($data)->pluck('id'))
        ->not->toContain($validated->id, $refused->id);
});

it('filtre par validation_status', function (string $status, string $expectedId) {
    $pending = pendingProvider();
    $validated = validatedProvider();
    $refused = User::factory()->intervenant()->create();
    $refused->providerProfile()->create([
        'kind' => 'gardien',
        'validation_status' => ProviderValidationStatus::Refuse->value,
    ]);

    $ids = ['pending' => $pending->id, 'validated' => $validated->id, 'refused' => $refused->id];

    $this->actingAs(backofficeUser(), 'sanctum')
        ->getJson('/api/v1/backoffice/providers?validation_status='.$status)
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $ids[$expectedId]);
})->with([
    'en_attente' => ['en_attente', 'pending'],
    'valide' => ['valide', 'validated'],
    'refuse' => ['refuse', 'refused'],
]);

it('rejette un filtre inconnu en 422', function () {
    $this->actingAs(backofficeUser(), 'sanctum')
        ->getJson('/api/v1/backoffice/providers?validation_status=inconnu')
        ->assertUnprocessable()
        ->assertJsonValidationErrors('validation_status');
});

it('pagine la liste par 20', function () {
    User::factory()->intervenant()->count(21)->create()
        ->each(function (User $user) {
            $user->providerProfile()->create([
                'kind' => 'prestataire',
                'validation_status' => ProviderValidationStatus::EnAttente->value,
            ]);
        });

    $page1 = $this->actingAs(backofficeUser(), 'sanctum')
        ->getJson('/api/v1/backoffice/providers')
        ->assertOk()
        ->assertJsonCount(20, 'data')
        ->assertJsonPath('meta.total', 21)
        ->assertJsonPath('meta.per_page', 20);

    $this->actingAs(backofficeUser(), 'sanctum')
        ->getJson('/api/v1/backoffice/providers?page=2')
        ->assertOk()
        ->assertJsonCount(1, 'data');
});

it('n\'expose ni e-mail ni téléphone des intervenants', function () {
    $pending = pendingProvider();

    $response = $this->actingAs(backofficeUser(), 'sanctum')
        ->getJson('/api/v1/backoffice/providers')
        ->assertOk();

    assertNoContactFields($response->json());
    expect($response->getContent())
        ->not->toContain($pending->email)
        ->not->toContain((string) $pending->phone);
});

it('exige un jeton Sanctum', function () {
    $this->getJson('/api/v1/backoffice/providers')->assertUnauthorized();
});
