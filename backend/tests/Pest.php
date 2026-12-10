<?php

use App\Domains\Identity\Domain\ProviderValidationStatus;
use App\Domains\Requests\Domain\RequestStatus;
use App\Domains\Requests\Domain\RequestType;
use App\Models\Mission;
use App\Models\Offer;
use App\Models\Payment;
use App\Models\ServiceRequest;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/*
|--------------------------------------------------------------------------
| Tests Pest —socle API Relais Diaspora
|--------------------------------------------------------------------------
|
| Les tests Feature tournent sur PostgreSQL (base relais_test, voir
| phpunit.xml) avec RefreshDatabase : chaque test repart d'un schéma
| propre, migrations comprises (trigger ledger_entries inclus).
|
*/

uses(TestCase::class, RefreshDatabase::class)->in('Feature');

/*
|--------------------------------------------------------------------------
| Helpers de test — comptes et objets métier
|--------------------------------------------------------------------------
*/

/** Client actif. */
function clientUser(): User
{
    return User::factory()->create();
}

/** Intervenant validé (validation_status = valide), actif. */
function validatedProvider(): User
{
    $user = User::factory()->intervenant()->create([
        'status' => 'actif',
    ]);
    $user->providerProfile()->create([
        'kind' => 'prestataire',
        'validation_status' => ProviderValidationStatus::Valide->value,
    ]);

    return $user;
}

/** Intervenant EN ATTENTE de validation (validation_status = en_attente). */
function pendingProvider(): User
{
    $user = User::factory()->intervenant()->create();
    $user->providerProfile()->create([
        'kind' => 'prestataire',
        'validation_status' => ProviderValidationStatus::EnAttente->value,
    ]);

    return $user;
}

/** Responsable back-office. */
function backofficeUser(): User
{
    return User::factory()->responsable()->create();
}

/** Corps JSON valide pour un `POST /requests` du type donné. */
function requestPayload(string $type, array $overrides = []): array
{
    $base = [
        'type' => $type,
        'title' => 'Ma demande de test',
        'description' => 'Description suffisamment longue pour être valide.',
        'location_public' => 'Cotonou, Akpakpa',
        'details' => [],
    ];

    return array_replace_recursive($base, $overrides);
}

/** Corps JSON valide par type de demande. */
function validPayloadFor(string $type): array
{
    return match ($type) {
        'course' => requestPayload('course', [
            'title' => 'Courses marché',
            'budget_max_xof' => 20000,
            'details' => ['pickup_place' => 'Marché', 'delivery_place' => 'Domicile'],
            'items' => [['label' => 'Riz', 'quantity' => 2]],
        ]),
        'service' => requestPayload('service', [
            'title' => 'Ménage complet',
            'details' => ['category' => 'ménage'],
        ]),
        'maison' => requestPayload('maison', [
            'title' => 'Gardiennage villa',
            'address_private' => 'Villa Kpalimé, rue 12',
            'details' => [
                'period_start' => now()->addDay()->toIso8601String(),
                'period_end' => now()->addDays(10)->toIso8601String(),
            ],
        ]),
        'construction' => requestPayload('construction', [
            'title' => 'Suivi chantier',
            'details' => [
                'work_type' => 'gros œuvre',
                'quote_required' => true,
            ],
        ]),
        default => requestPayload($type),
    };
}

/** Crée une demande directement en base (pour tester les autres routes). */
function makeRequest(User $client, array $attributes = []): ServiceRequest
{
    return ServiceRequest::create(array_merge([
        'client_id' => $client->id,
        'type' => RequestType::Course->value,
        'title' => 'Demande test',
        'description' => 'Description de test',
        'location_public' => 'Cotonou',
        'status' => RequestStatus::Publiee->value,
        'details' => ['pickup_place' => 'A', 'delivery_place' => 'B'],
    ], $attributes));
}

/** Crée une offre directement en base. */
function makeOffer(ServiceRequest $request, User $provider, array $attributes = []): Offer
{
    return Offer::create(array_merge([
        'request_id' => $request->id,
        'provider_id' => $provider->id,
        'price_xof' => 10000,
        'delay_hours' => 24,
        'status' => 'en_attente',
    ], $attributes));
}

/**
 * Crée une mission directement en base, avec sa demande
 * `attribuee`, son offre `acceptee` et sa première étape —
 * l'état dans lequel AcceptOffer laisse une mission.
 */
function makeMission(User $client, User $provider, string $status = 'attribuee'): Mission
{
    $request = makeRequest($client, ['status' => RequestStatus::Attribuee->value]);
    $offer = makeOffer($request, $provider, ['status' => 'acceptee']);

    $mission = Mission::create([
        'request_id' => $request->id,
        'offer_id' => $offer->id,
        'client_id' => $client->id,
        'provider_id' => $provider->id,
        'status' => $status,
    ]);

    $mission->steps()->create([
        'status' => 'attribuee',
        'actor_id' => $client->id,
    ]);

    return $mission;
}

/**
 * UploadFile image réel (GD) pour les tests de preuves : le
 * contenu est une vraie image, pas un faux fichier texte.
 */
function imageUpload(string $name = 'preuve.jpg', int $size = 64): UploadedFile
{
    $path = (string) tempnam(sys_get_temp_dir(), 'test-img-');

    $image = imagecreatetruecolor($size, $size);
    imagefill($image, 0, 0, imagecolorallocate($image, 120, 140, 160));
    imagejpeg($image, $path, 90);
    imagedestroy($image);

    return new UploadedFile($path, $name, 'image/jpeg', null, true);
}

/**
 * Image JPEG réelle de dimensions arbitraires — pour tester la
 * borne anti « bombe de décompression » sans allouer de gros
 * bitmap (ex. 5000×8 px : peu de pixels, grande largeur).
 */
function sizedImageUpload(int $width, int $height): UploadedFile
{
    $path = (string) tempnam(sys_get_temp_dir(), 'test-img-');

    $image = imagecreatetruecolor($width, $height);
    imagefill($image, 0, 0, imagecolorallocate($image, 120, 140, 160));
    imagejpeg($image, $path, 90);
    imagedestroy($image);

    return new UploadedFile($path, 'grande.jpg', 'image/jpeg', null, true);
}

/**
 * Corps JSON valide pour `POST /requests/{id}/offers`. */
/** Marque la politique chat comme acceptée (sans passer par la route). */
function acceptChatPolicy(User $user): User
{
    $user->forceFill(['chat_policy_accepted_at' => now()])->save();

    return $user;
}

function offerPayload(int $price = 10000, int $delay = 24): array
{
    return ['price_xof' => $price, 'delay_hours' => $delay, 'message' => 'Je peux m\'en charger.'];
}

/*
|--------------------------------------------------------------------------
| Helpers J6 — paiement, webhook PSP signé, OTP de paiement
|--------------------------------------------------------------------------
|
| Le webhook est signé exactement comme le simulateur :
| X-Signature = HMAC-SHA256("timestamp.corps_brut", secret) et
| X-Timestamp = unix time. Le secret de test est fixé dans
| phpunit.xml (PSP_WEBHOOK_SECRET=test-webhook-secret).
|
*/

/** Corps d'un webhook PSP pour un paiement donné. */
function webhookBody(Payment $payment, string $type, ?string $eventId = null, array $extra = []): array
{
    return [
        'event_id' => $eventId ?? 'evt-'.bin2hex(random_bytes(8)),
        'type' => $type,
        'payload' => array_merge([
            'payment_id' => $payment->id,
            'psp_reference' => 'psp-test',
            'amount_xof' => $payment->amount_xof,
            'currency' => 'XOF',
        ], $extra),
    ];
}

/** Envoie un webhook correctement signé à POST /api/v1/webhooks/psp. */
function postSignedWebhook(TestCase $t, array $body, ?int $timestamp = null, ?string $secret = 'test-webhook-secret'): TestResponse
{
    $raw = json_encode($body);
    $ts = (string) ($timestamp ?? time());
    $signature = hash_hmac('sha256', $ts.'.'.$raw, (string) $secret);

    return $t->call(
        'POST',
        '/api/v1/webhooks/psp',
        [],
        [],
        [],
        [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_X_SIGNATURE' => $signature,
            'HTTP_X_TIMESTAMP' => $ts,
        ],
        $raw,
    );
}

/** Envoie un webhook avec une signature brute arbitraire (tests négatifs). */
function postRawWebhook(TestCase $t, string $raw, ?string $signature, ?string $timestamp): TestResponse
{
    $server = ['CONTENT_TYPE' => 'application/json'];
    if ($signature !== null) {
        $server['HTTP_X_SIGNATURE'] = $signature;
    }
    if ($timestamp !== null) {
        $server['HTTP_X_TIMESTAMP'] = $timestamp;
    }

    return $t->call('POST', '/api/v1/webhooks/psp', [], [], [], $server, $raw);
}

/**
 * Fixe un OTP de paiement connu dans le cache (usage unique,
 * hash bcrypt) — même clé que PaymentOtp, pour tester
 * `POST /payments/{id}/confirm` sans passer par les logs.
 */
function setPaymentOtp(Payment $payment, string $purpose, string $code = '123456'): void
{
    Cache::put(
        "payotp:{$payment->id}:{$purpose}",
        Hash::make($code),
        now()->addMinutes(5),
    );
}

/** Fait passer un paiement par les webhooks jusqu'à un état cible. */
function drivePayment(TestCase $t, Payment $payment, string $type): void
{
    postSignedWebhook($t, webhookBody($payment->fresh(), $type))->assertOk();
}

/*
|--------------------------------------------------------------------------
| J7 — webhooks LiveKit (JWT HS256 + claim sha256 du corps brut)
|--------------------------------------------------------------------------
|
| Le format reproduit celui de `livekit/protocol/webhook/verifier.go` :
| Authorization = JWT brut signé avec LIVEKIT_API_SECRET, claim
| `sha256` = base64(SHA256(corps)). Clé/secret de test dans
| phpunit.xml.
|
*/

/** Construit un JWT HS256 arbitraire pour les tests LiveKit. */
function livekitJwt(array $claims, string $secret = 'test-livekit-secret-32chars-minimum'): string
{
    $b64 = fn (string $data): string => rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    $header = $b64((string) json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
    $payload = $b64((string) json_encode($claims));
    $signature = $b64(hash_hmac('sha256', $header.'.'.$payload, $secret, true));

    return $header.'.'.$payload.'.'.$signature;
}

/**
 * Envoie un webhook LiveKit signé à POST /api/v1/webhooks/livekit.
 * `$body` est le payload JSON ; le claim `sha256` est calculé
 * dessus comme le fait le serveur LiveKit.
 */
function postLivekitWebhook(
    TestCase $t,
    array $body,
    ?string $secret = 'test-livekit-secret-32chars-minimum',
    ?string $apiKey = 'test-livekit-key',
    ?int $expiresIn = 300,
    bool $omitSha256 = false,
): TestResponse {
    $raw = (string) json_encode($body);
    $now = time();
    $claims = [
        'iss' => $apiKey,
        'exp' => $now + ($expiresIn ?? 300),
        'nbf' => $now,
        'iat' => $now,
    ];
    if (! $omitSha256) {
        $claims['sha256'] = base64_encode(hash('sha256', $raw, true));
    }

    return $t->call(
        'POST',
        '/api/v1/webhooks/livekit',
        [],
        [],
        [],
        [
            'CONTENT_TYPE' => 'application/webhook+json',
            'HTTP_AUTHORIZATION' => livekitJwt($claims, (string) $secret),
        ],
        $raw,
    );
}

/**
 * Vérifie qu'aucune clé `email`/`phone` (à tout niveau) n'apparaît
 * dans la charge utile JSON — règle absolue du projet.
 */
function assertNoContactFields(array $payload): void
{
    $found = [];
    $walk = function ($node, string $path) use (&$walk, &$found) {
        if (! is_array($node)) {
            return;
        }
        foreach ($node as $key => $value) {
            if (in_array($key, ['email', 'phone', 'email_verified_at'], true)) {
                $found[] = $path.'.'.$key;
            }
            $walk($value, $path.'.'.$key);
        }
    };
    $walk($payload, '');

    expect($found)->toBeEmpty('Champs de contact exposés : '.implode(', ', $found));
}
