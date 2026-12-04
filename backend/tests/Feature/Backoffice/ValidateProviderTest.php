<?php

use App\Domains\Identity\Domain\ProviderValidationStatus;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/*
|--------------------------------------------------------------------------
| POST /api/v1/backoffice/providers/{id}/validate — responsable uniquement
|--------------------------------------------------------------------------
*/

function pendingProvider(): User
{
    $user = User::factory()->intervenant()->create();
    $user->providerProfile()->create([
        'kind' => 'prestataire',
        'validation_status' => ProviderValidationStatus::EnAttente->value,
    ]);

    return $user;
}

it('valide un intervenant et trace la décision dans audit_logs', function () {
    $responsable = User::factory()->responsable()->create();
    $provider = pendingProvider();

    $this->actingAs($responsable, 'sanctum')
        ->postJson("/api/v1/backoffice/providers/{$provider->id}/validate", [
            'approved' => true,
        ])
        ->assertOk()
        ->assertJsonPath('validation_status', 'valide')
        ->assertJsonPath('user_status', 'actif');

    expect(DB::table('audit_logs')->where('action', 'provider.validated')->count())->toBe(1);
});

it('refuse un intervenant avec motif et le garde en attente', function () {
    $responsable = User::factory()->responsable()->create();
    $provider = pendingProvider();

    $this->actingAs($responsable, 'sanctum')
        ->postJson("/api/v1/backoffice/providers/{$provider->id}/validate", [
            'approved' => false,
            'reason' => 'Pièce didentité illisible',
        ])
        ->assertOk()
        ->assertJsonPath('validation_status', 'refuse');

    expect($provider->fresh()->status->value)->toBe('en_attente');
});

it('exige un motif en cas de refus', function () {
    $responsable = User::factory()->responsable()->create();
    $provider = pendingProvider();

    $this->actingAs($responsable, 'sanctum')
        ->postJson("/api/v1/backoffice/providers/{$provider->id}/validate", [
            'approved' => false,
        ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('reason');
});

it('interdit un client de valider un intervenant', function () {
    $client = User::factory()->create();
    $provider = pendingProvider();

    $this->actingAs($client, 'sanctum')
        ->postJson("/api/v1/backoffice/providers/{$provider->id}/validate", [
            'approved' => true,
        ])
        ->assertForbidden();
});

it('interdit un intervenant de valider un autre intervenant', function () {
    $provider = pendingProvider();
    $other = pendingProvider();

    $this->actingAs($provider, 'sanctum')
        ->postJson("/api/v1/backoffice/providers/{$other->id}/validate", [
            'approved' => true,
        ])
        ->assertForbidden();
});

it('exige une authentification', function () {
    $provider = pendingProvider();

    $this->postJson("/api/v1/backoffice/providers/{$provider->id}/validate", [
        'approved' => true,
    ])->assertUnauthorized();
});

it('renvoie 404 pour un client sans profil provider', function () {
    $responsable = User::factory()->responsable()->create();
    $client = User::factory()->create();

    $this->actingAs($responsable, 'sanctum')
        ->postJson("/api/v1/backoffice/providers/{$client->id}/validate", [
            'approved' => true,
        ])
        ->assertNotFound();
});
