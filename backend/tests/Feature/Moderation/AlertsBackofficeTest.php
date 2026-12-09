<?php

use App\Domains\Moderation\Application\SendMessage;
use App\Models\Alert;
use App\Models\Detection;
use Illuminate\Support\Facades\DB;

/*
|--------------------------------------------------------------------------
| J5 — back-office des alertes : GET /backoffice/alerts,
| POST /backoffice/alerts/{id}/handle,
| POST /backoffice/users/{id}/restriction (responsable/admin).
|--------------------------------------------------------------------------
*/

/** Crée une alerte `manager_contact` via le cas d'usage d'envoi. */
function makeManagerContactAlert(): array
{
    $client = acceptChatPolicy(clientUser());
    $provider = acceptChatPolicy(validatedProvider());
    $mission = makeMission($client, $provider);

    $warnings = [];
    app(SendMessage::class)
        ->handle($mission, $client, 'Donne-moi le numéro du responsable', $warnings);

    return [$client, $provider, $mission, Alert::sole()];
}

it('liste les alertes pour un responsable, avec filtres', function () {
    [, , , $alert] = makeManagerContactAlert();
    $responsable = backofficeUser();

    $response = $this->actingAs($responsable, 'sanctum')
        ->getJson('/api/v1/backoffice/alerts')
        ->assertOk();

    expect($response->json('data'))->toHaveCount(1);
    $item = $response->json('data.0');
    expect($item['reason'])->toBe('manager_contact')
        ->and($item['status'])->toBe('ouverte')
        ->and($item['user']['role'])->toBe('client')
        ->and($item['detection']['rules'])->toContain('manager_contact');

    // Filtres.
    $this->actingAs($responsable, 'sanctum')
        ->getJson('/api/v1/backoffice/alerts?status=traitee')
        ->assertOk()
        ->assertJsonCount(0, 'data');

    $this->actingAs($responsable, 'sanctum')
        ->getJson('/api/v1/backoffice/alerts?reason=circumvention')
        ->assertOk()
        ->assertJsonCount(0, 'data');

    $this->actingAs($responsable, 'sanctum')
        ->getJson('/api/v1/backoffice/alerts?reason=manager_contact')
        ->assertOk()
        ->assertJsonCount(1, 'data');
});

it('interdit les alertes aux clients et intervenants (403)', function () {
    makeManagerContactAlert();

    $this->actingAs(clientUser(), 'sanctum')
        ->getJson('/api/v1/backoffice/alerts')
        ->assertForbidden();

    $this->actingAs(validatedProvider(), 'sanctum')
        ->getJson('/api/v1/backoffice/alerts')
        ->assertForbidden();
});

it('traite une alerte (en_cours puis traitee) avec résolution', function () {
    [, , , $alert] = makeManagerContactAlert();
    $responsable = backofficeUser();

    $this->actingAs($responsable, 'sanctum')
        ->postJson("/api/v1/backoffice/alerts/{$alert->id}/handle", [
            'status' => 'en_cours',
            'resolution' => 'Vérification en cours.',
        ])
        ->assertOk()
        ->assertJsonPath('data.status', 'en_cours')
        ->assertJsonPath('data.handled_by.id', $responsable->id);

    expect($alert->fresh()->handled_at)->not->toBeNull();

    $this->actingAs($responsable, 'sanctum')
        ->postJson("/api/v1/backoffice/alerts/{$alert->id}/handle", [
            'status' => 'traitee',
            'resolution' => 'Fausse alerte, message légitime.',
        ])
        ->assertOk()
        ->assertJsonPath('data.status', 'traitee');

    // Une alerte traitée est terminale.
    $this->actingAs($responsable, 'sanctum')
        ->postJson("/api/v1/backoffice/alerts/{$alert->id}/handle", [
            'status' => 'en_cours',
        ])
        ->assertStatus(409);
});

it('masque la résolution si elle contient des coordonnées', function () {
    [, , , $alert] = makeManagerContactAlert();
    $responsable = backofficeUser();

    $response = $this->actingAs($responsable, 'sanctum')
        ->postJson("/api/v1/backoffice/alerts/{$alert->id}/handle", [
            'status' => 'traitee',
            'resolution' => 'Contacté au 90 12 34 56.',
        ])
        ->assertOk();

    expect($response->json('warnings'))->toBeArray()->not->toBeEmpty();
    expect($alert->fresh()->resolution)->not->toContain('90 12 34 56');

    // La détection de la résolution est journalisée.
    expect(Detection::where('source_type', 'alert_resolution')->count())->toBe(1);
});

it('rejette une résolution avec coordonnées bloquantes (422)', function () {
    [, , , $alert] = makeManagerContactAlert();
    $responsable = backofficeUser();

    $this->actingAs($responsable, 'sanctum')
        ->postJson("/api/v1/backoffice/alerts/{$alert->id}/handle", [
            'status' => 'traitee',
            'resolution' => 'Numéro du responsable : 90 12 34 56',
        ])
        ->assertStatus(422);

    // L'alerte n'est PAS traitée.
    expect($alert->fresh()->status->value)->toBe('ouverte');
});

it('confirme puis lève une restriction, tracé dans audit_logs', function () {
    $target = clientUser();
    $responsable = backofficeUser();

    $this->actingAs($responsable, 'sanctum')
        ->postJson("/api/v1/backoffice/users/{$target->id}/restriction", [
            'action' => 'confirmer',
            'motif' => 'Récidive de demandes de contact.',
        ])
        ->assertOk();

    $target = $target->fresh();
    expect($target->status->value)->toBe('restreint')
        ->and($target->restricted_until)->not->toBeNull()
        ->and($target->isRestricted())->toBeTrue();

    expect(DB::table('audit_logs')->where('action', 'user.restriction.confirmed')->count())->toBe(1);

    $this->actingAs($responsable, 'sanctum')
        ->postJson("/api/v1/backoffice/users/{$target->id}/restriction", [
            'action' => 'lever',
            'motif' => 'Examen terminé, compte régularisé.',
        ])
        ->assertOk();

    $target = $target->fresh();
    expect($target->status->value)->toBe('actif')
        ->and($target->restricted_until)->toBeNull()
        ->and($target->isRestricted())->toBeFalse();

    expect(DB::table('audit_logs')->where('action', 'user.restriction.lifted')->count())->toBe(1);
});

it('refuse de lever une restriction inexistante (409)', function () {
    $target = clientUser();
    $responsable = backofficeUser();

    $this->actingAs($responsable, 'sanctum')
        ->postJson("/api/v1/backoffice/users/{$target->id}/restriction", [
            'action' => 'lever',
            'motif' => 'Rien à lever.',
        ])
        ->assertStatus(409);
});

it('interdit la restriction aux clients et intervenants (403)', function () {
    $target = clientUser();

    $this->actingAs(clientUser(), 'sanctum')
        ->postJson("/api/v1/backoffice/users/{$target->id}/restriction", [
            'action' => 'confirmer',
            'motif' => 'test',
        ])
        ->assertForbidden();
});
