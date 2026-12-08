<?php

use App\Domains\Requests\Domain\MissionStatus;
use App\Models\Mission;
use Illuminate\Support\Facades\Hash;

/*
|--------------------------------------------------------------------------
| POST /api/v1/missions/{id}/delivery-code (+ /validate)
|--------------------------------------------------------------------------
*/

/** Fait passer une mission au statut en_route avec un code actif. */
function missionEnRoute(): array
{
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'en_route');

    return [$client, $provider, $mission];
}

it('le client génère un code : hashé en base, code rendu une seule fois', function () {
    [$client, , $mission] = missionEnRoute();

    $response = $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/delivery-code")
        ->assertOk();

    $code = $response->json('delivery_code');
    expect($code)->toMatch('/^\d{6}$/');

    $fresh = $mission->fresh();
    expect($fresh->delivery_code_hash)->not->toBeNull()
        ->and($fresh->delivery_code_hash)->not->toBe($code) // jamais en clair
        ->and(Hash::check($code, $fresh->delivery_code_hash))->toBeTrue()
        ->and($fresh->delivery_code_attempts)->toBe(0)
        ->and($fresh->delivery_code_expires_at)->not->toBeNull();

    // Le code n'apparaît NULLE PART ailleurs dans la réponse.
    expect(json_encode($response->json('data')))->not->toContain($code);
    assertNoContactFields($response->json());
});

it('refuse la génération hors mission en_route (409)', function (string $status) {
    $client = clientUser();
    $mission = makeMission($client, validatedProvider(), $status);

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/delivery-code")
        ->assertConflict();
})->with(['attribuee', 'en_cours', 'livree', 'annulee']);

it('l\'intervenant ne peut pas générer le code (403)', function () {
    [, $provider, $mission] = missionEnRoute();

    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/delivery-code")
        ->assertForbidden();
});

it('un nouveau code invalide l\'ancien', function () {
    [$client, , $mission] = missionEnRoute();

    $first = $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/delivery-code")
        ->json('delivery_code');

    $second = $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/delivery-code")
        ->json('delivery_code');

    expect(Hash::check($first, $mission->fresh()->delivery_code_hash))->toBeFalse()
        ->and(Hash::check($second, $mission->fresh()->delivery_code_hash))->toBeTrue();
});

it('l\'intervenant valide le bon code : mission livree, hash effacé', function () {
    [$client, $provider, $mission] = missionEnRoute();

    $code = $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/delivery-code")
        ->json('delivery_code');

    $response = $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/delivery-code/validate", ['code' => $code])
        ->assertOk()
        ->assertJsonPath('data.status', 'livree');

    $fresh = $mission->fresh();
    expect($fresh->status)->toBe(MissionStatus::Livree)
        ->and($fresh->delivered_at)->not->toBeNull()
        ->and($fresh->delivery_code_hash)->toBeNull() // usage unique
        ->and($fresh->steps()->where('status', 'livree')->count())->toBe(1);

    assertNoContactFields($response->json());
});

it('un code déjà utilisé ne fonctionne plus', function () {
    [$client, $provider, $mission] = missionEnRoute();

    $code = $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/delivery-code")
        ->json('delivery_code');

    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/delivery-code/validate", ['code' => $code])
        ->assertOk();

    // La mission est livree : revalider → 409 (transition impossible).
    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/delivery-code/validate", ['code' => $code])
        ->assertConflict();
});

it('un code faux renvoie 422 et incrémente le compteur', function () {
    [$client, $provider, $mission] = missionEnRoute();

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/delivery-code")
        ->assertOk();

    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/delivery-code/validate", ['code' => '000000'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('code');

    expect($mission->fresh()->delivery_code_attempts)->toBe(1)
        ->and($mission->fresh()->status)->toBe(MissionStatus::EnRoute);
});

it('un code expiré est refusé (422)', function () {
    [$client, $provider, $mission] = missionEnRoute();

    $code = $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/delivery-code")
        ->json('delivery_code');

    // Force l'expiration.
    $mission->forceFill(['delivery_code_expires_at' => now()->subMinute()])->save();

    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/delivery-code/validate", ['code' => $code])
        ->assertUnprocessable();
});

it('au-delà du quota de tentatives : 429 et code invalidé', function () {
    [$client, $provider, $mission] = missionEnRoute();

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/delivery-code")
        ->assertOk();

    // delivery_code.max_attempts = 5 : les 4 premiers échecs → 422,
    // le 5e → 429 et invalidation.
    for ($i = 0; $i < 4; $i++) {
        $this->actingAs($provider, 'sanctum')
            ->postJson("/api/v1/missions/{$mission->id}/delivery-code/validate", ['code' => '999999'])
            ->assertUnprocessable();
    }

    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/delivery-code/validate", ['code' => '999999'])
        ->assertStatus(429);

    $fresh = $mission->fresh();
    expect($fresh->delivery_code_hash)->toBeNull() // invalidé
        ->and($fresh->status)->toBe(MissionStatus::EnRoute);
});

it('le client ne peut pas valider le code (403)', function () {
    [$client, , $mission] = missionEnRoute();

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/delivery-code/validate", ['code' => '123456'])
        ->assertForbidden();
});

it('un tiers ne peut pas valider le code (403)', function () {
    [, , $mission] = missionEnRoute();

    $this->actingAs(clientUser(), 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/delivery-code/validate", ['code' => '123456'])
        ->assertForbidden();
});

it('valide le format du code (422 si pas 6 chiffres)', function () {
    [, $provider, $mission] = missionEnRoute();

    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/missions/{$mission->id}/delivery-code/validate", ['code' => '12'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('code');
});
