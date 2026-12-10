<?php

use App\Models\Alert;
use App\Models\CallSession;
use App\Models\Dispute;
use App\Models\File;
use App\Models\Message;
use App\Models\Mission;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/*
|--------------------------------------------------------------------------
| J7 — confidentialité GLOBALE : toutes les routes API
|--------------------------------------------------------------------------
|
| Le test énumère les routes RÉELLEMENT enregistrées
| (`Route::getRoutes()`, préfixe api/v1) et les appelle toutes en
| tant que TIERS (utilisateur sans lien avec les objets). Pour
| chacune, la réponse ne doit contenir NI la clé NI la valeur
| d'un e-mail ou d'un téléphone — la règle absolue du projet.
|
| Les routes destructrices pour le compte appelant (DELETE /me)
| sont exclues du balayage et couvertes par leur test dédié.
|
*/

/** Corps d'une requête minimal pour les POST du balayage (le code HTTP importe peu, la fuite compte). */
function privacyCall(TestCase $test, string $method, string $uri, User $user): TestResponse
{
    return match ($method) {
        'GET', 'HEAD' => $test->actingAs($user, 'sanctum')->get($uri),
        'POST' => $test->actingAs($user, 'sanctum')->postJson($uri, []),
        'DELETE' => $test->actingAs($user, 'sanctum')->deleteJson($uri),
        'PUT', 'PATCH' => $test->actingAs($user, 'sanctum')->putJson($uri, []),
        default => $test->actingAs($user, 'sanctum')->get($uri),
    };
}

/** Remplace les {paramètres} d'une uri de route par les ids des fixtures. */
function resolvePrivacyUri(string $uri, array $ids): string
{
    // Paramètres nommés explicitement.
    $uri = str_replace('{offerId}', $ids['offers/{offerId}'], $uri);

    // {id} : la ressource dépend du préfixe de l'uri.
    return (string) preg_replace_callback('/\{id\}/', function ($m) use ($uri, $ids) {
        foreach ($ids as $prefix => $value) {
            if (str_contains($uri, $prefix)) {
                return $value;
            }
        }

        return '00000000-0000-0000-0000-000000000000';
    }, $uri);
}

it('balaye TOUTES les routes API : aucune coordonnée d\'un tiers ne fuit', function () {
    Storage::fake('local');

    // --- Fixtures : deux participants et leurs objets ---
    $client = clientUser();
    $provider = validatedProvider();
    $outsider = clientUser();
    $backoffice = backofficeUser();

    $request = makeRequest($client);
    $offer = makeOffer($request, $provider);
    $mission = makeMission($client, $provider, 'livree');
    $payment = Payment::create([
        'mission_id' => $mission->id,
        'payer_id' => $client->id,
        'amount_xof' => 10000,
        'status' => 'cloture',
        'idempotency_key' => 'privacy-'.Str::random(8),
        'client_confirmed_at' => now(),
        'provider_confirmed_at' => now(),
    ]);
    $dispute = Dispute::create([
        'payment_id' => Payment::create([
            'mission_id' => makeMission($client, $provider, 'en_cours')->id,
            'payer_id' => $client->id,
            'amount_xof' => 5000,
            'status' => 'litige',
            'idempotency_key' => 'privacy-d-'.Str::random(8),
        ])->id,
        'opened_by' => $client->id,
        'reason' => 'Litige de test',
        'status' => 'ouvert',
    ]);
    $alert = Alert::create([
        'user_id' => $provider->id,
        'reason' => 'manager_contact',
        'status' => 'ouverte',
    ]);
    $file = File::create([
        'owner_id' => $provider->id,
        'mission_id' => $mission->id,
        'kind' => 'proof',
        'disk_path' => 'preuves/test.jpg',
        'mime_type' => 'image/jpeg',
        'size_bytes' => 4,
        'sha256' => hash('sha256', 'test'),
    ]);
    Storage::disk('local')->put($file->disk_path, "\xFF\xD8\xFF\xD9");
    Message::create([
        'mission_id' => $mission->id,
        'sender_id' => $client->id,
        'body' => 'Bonjour, message de test',
        'was_masked' => false,
    ]);
    CallSession::create([
        'mission_id' => $mission->id,
        'room_name' => (string) Str::uuid(),
        'started_by' => $client->id,
        'started_at' => now(),
    ]);

    // Coordonnées à ne JAMAIS voir dans une réponse.
    $forbidden = collect([$client, $provider, $outsider, $backoffice])
        ->flatMap(fn (User $u) => [$u->email, $u->phone])
        ->filter()
        ->all();

    // Correspondance uri → identifiants pour les paramètres {…}.
    $ids = [
        'missions' => $mission->id,
        'requests' => $request->id,
        'offers/{offerId}' => $offer->id,
        'payments' => $payment->id,
        'files' => $file->id,
        'backoffice/alerts' => $alert->id,
        'backoffice/disputes' => $dispute->id,
        'backoffice/providers' => $provider->id,
        'backoffice/users' => $client->id,
    ];

    $routes = collect(Route::getRoutes()->getRoutes())
        ->filter(fn ($route) => str_starts_with($route->uri(), 'api/v1'))
        ->reject(fn ($route) => $route->uri() === 'api/v1/me') // DELETE /me : test dédié
        ->values();

    expect($routes)->not->toBeEmpty();

    $checked = [];
    foreach ($routes as $route) {
        $uri = resolvePrivacyUri($route->uri(), $ids);
        foreach ($route->methods() as $method) {
            if (in_array($method, ['HEAD', 'OPTIONS'], true)) {
                continue;
            }

            $response = privacyCall($this, $method, '/'.$uri, $outsider);
            $body = (string) $response->getContent();
            $checked[] = $method.' /'.$uri.' → '.$response->getStatusCode();

            foreach ($forbidden as $secret) {
                expect($body)->not->toContain($secret,
                    "{$method} /{$uri} fuit une coordonnée ({$response->getStatusCode()})");
            }

            // Niveau clés : jamais de champ email/phone dans le JSON.
            // On ne contrôle que les réponses 2xx : les 422 de
            // validation nomment les champs (`errors.email`) sans
            // jamais exposer de valeur — ce ne sont pas des fuites.
            if ($response->isSuccessful() && $response->headers->get('content-type') === 'application/json') {
                assertNoContactFields($response->json() ?? []);
            }
        }
    }

    // Le rapport liste les routes effectivement balayées.
    fwrite(STDERR, "\nRoutes balayées : ".count($checked)."\n".implode("\n", $checked)."\n");
});

it('ne fuit pas les coordonnées du provider au client (et inversement) sur les GET', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'livree');

    $providerContacts = [$provider->email, $provider->phone];
    $clientContacts = [$client->email, $client->phone];

    // Le client voit la mission : aucune coordonnée du provider.
    $asClient = $this->actingAs($client, 'sanctum')
        ->getJson("/api/v1/missions/{$mission->id}")
        ->assertOk();
    foreach ($providerContacts as $secret) {
        expect($asClient->getContent())->not->toContain($secret);
    }
    assertNoContactFields($asClient->json());

    // Le provider voit la mission : aucune coordonnée du client.
    $asProvider = $this->actingAs($provider, 'sanctum')
        ->getJson("/api/v1/missions/{$mission->id}")
        ->assertOk();
    foreach ($clientContacts as $secret) {
        expect($asProvider->getContent())->not->toContain($secret);
    }
    assertNoContactFields($asProvider->json());
});
