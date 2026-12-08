<?php

use App\Models\File;
use App\Models\Mission;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

/*
|--------------------------------------------------------------------------
| Fichiers de preuve — ingestion, stockage privé, téléchargement
|--------------------------------------------------------------------------
*/

beforeEach(function () {
    Storage::fake('local');
});

/** Déclare une étape preuve_deposee avec les uploads donnés. */
function declareProof(TestCase $test, array $uploads, Mission $mission, User $provider)
{
    return $test->actingAs($provider, 'sanctum')->post(
        "/api/v1/missions/{$mission->id}/steps",
        ['status' => 'preuve_deposee', 'proofs' => $uploads],
    );
}

it('refuse un fichier qui n\'est pas une image (422)', function () {
    $mission = makeMission(clientUser(), validatedProvider(), 'en_cours');
    $provider = $mission->provider;

    $fake = UploadedFile::fake()->create('document.pdf', 100, 'application/pdf');

    declareProof($this, [$fake], $mission, $provider)->assertUnprocessable();
});

it('refuse une extension trompeuse (texte renommé .png)', function () {
    $mission = makeMission(clientUser(), validatedProvider(), 'en_cours');
    $provider = $mission->provider;

    // Du texte brut avec une extension .png : le MIME réel
    // (fileinfo) est text/plain → refus 422.
    $fake = UploadedFile::fake()->create('photo.png', 50, 'text/plain');

    declareProof($this, [$fake], $mission, $provider)->assertUnprocessable();
});

it('refuse un fichier de plus de 5 Mo (422)', function () {
    $mission = makeMission(clientUser(), validatedProvider(), 'en_cours');
    $provider = $mission->provider;

    $fake = UploadedFile::fake()->image('lourde.jpg')->size(6000);

    declareProof($this, [$fake], $mission, $provider)->assertUnprocessable();
});

it('refuse une image dont les dimensions dépassent 4096 px (422)', function () {
    $mission = makeMission(clientUser(), validatedProvider(), 'en_cours');
    $provider = $mission->provider;

    // 5000×8 px : peu de pixels (pas de coût mémoire en test) mais
    // largeur > 4096 — le contrôle doit lire les dimensions AVANT
    // tout décodage GD.
    declareProof($this, [sizedImageUpload(5000, 8)], $mission, $provider)
        ->assertUnprocessable()
        ->assertJsonValidationErrors('proofs');
});

it('stocke le fichier sous un nom UUID, jamais le nom d\'origine', function () {
    $mission = makeMission(clientUser(), validatedProvider(), 'en_cours');
    $provider = $mission->provider;

    declareProof($this, [imageUpload('mon-recu-secret.jpg')], $mission, $provider)->assertCreated();

    $file = File::sole();

    expect($file->disk_path)->not->toContain('mon-recu-secret')
        ->and($file->disk_path)->toMatch('#^missions/'.preg_quote($mission->id, '#').'/[0-9a-f-]+\.jpg$#')
        ->and($file->mime_type)->toBe('image/jpeg')
        ->and($file->sha256)->toHaveLength(64)
        ->and($file->size_bytes)->toBeGreaterThan(0)
        ->and($file->kind)->toBe('receipt'); // demande de type course
});

it('ré-encode l\'image et efface les métadonnées EXIF', function () {
    $mission = makeMission(clientUser(), validatedProvider(), 'en_cours');
    $provider = $mission->provider;

    // JPEG avec un segment APP1 « Exif » injecté à la main : GD
    // le lit sans problème, le ré-encodage doit le supprimer.
    $clean = imageUpload('avec-exif.jpg');
    $jpeg = file_get_contents($realPath = $clean->getRealPath());
    $exif = "Exif\x00\x00".str_repeat('A', 64);
    $withExif = substr($jpeg, 0, 2)."\xFF\xE1".pack('n', strlen($exif) + 2).$exif.substr($jpeg, 2);
    file_put_contents($realPath, $withExif);

    declareProof($this, [$clean], $mission, $provider)->assertCreated();

    $file = File::sole();
    $stored = Storage::disk('local')->get($file->disk_path);

    expect($stored)->not->toContain('Exif')
        ->and(substr($stored, 0, 2))->toBe("\xFF\xD8"); // toujours un JPEG valide
});

it('télécharge la preuve pour les deux participants (200)', function (string $who) {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'en_cours');

    declareProof($this, [imageUpload()], $mission, $provider)->assertCreated();
    $file = File::sole();

    $user = $who === 'client' ? $client : $provider;

    $response = $this->actingAs($user, 'sanctum')
        ->get("/api/v1/files/{$file->id}")
        ->assertOk();

    expect($response->headers->get('X-Content-Type-Options'))->toBe('nosniff')
        ->and($response->headers->get('Content-Type'))->toContain('image/jpeg');

    // Le nom d'origine n'apparaît jamais dans la réponse.
    expect($response->headers->get('Content-Disposition'))->not->toContain('preuve.jpg');
})->with(['client', 'provider']);

it('refuse le téléchargement à un tiers (403)', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'en_cours');

    declareProof($this, [imageUpload()], $mission, $provider)->assertCreated();
    $file = File::sole();

    $this->actingAs(clientUser(), 'sanctum')
        ->get("/api/v1/files/{$file->id}")
        ->assertForbidden();
});

it('renvoie 404 pour un fichier inconnu ou non-UUID', function () {
    $this->actingAs(clientUser(), 'sanctum')
        ->get('/api/v1/files/'.Str::uuid())
        ->assertNotFound();

    $this->actingAs(clientUser(), 'sanctum')
        ->get('/api/v1/files/pas-un-uuid')
        ->assertNotFound();
});

it('aucun chemin disque dans les réponses JSON', function () {
    $client = clientUser();
    $provider = validatedProvider();
    $mission = makeMission($client, $provider, 'en_cours');

    $response = declareProof($this, [imageUpload()], $mission, $provider)->assertCreated();

    $payload = json_encode($response->json());
    expect($payload)->not->toContain('disk_path')
        ->not->toContain('missions/');

    // Idem dans le détail de la mission.
    $detail = $this->actingAs($client, 'sanctum')
        ->getJson("/api/v1/missions/{$mission->id}")
        ->assertOk();

    expect(json_encode($detail->json()))->not->toContain('disk_path');
});
