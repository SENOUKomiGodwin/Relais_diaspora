<?php

namespace App\Domains\Requests\Application;

use App\Models\File;
use App\Models\Mission;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;

/**
 * Stockage d'une preuve de mission sur le disque privé.
 *
 * Défenses (menace T24) :
 * - le type MIME réel est revérifié avec `fileinfo` (getMimeType),
 *   pas seulement l'extension ni la validation de formulaire ;
 * - les DIMENSIONS sont bornées avant tout décodage : un fichier de
 *   5 Mo peut décrire 20 000 × 20 000 px une fois décompressé et
 *   faire exploser la mémoire GD (« bombe de décompression ») ;
 * - l'image est DÉCODÉE puis RÉ-ENCODÉE par GD avant stockage :
 *   tout conteneur piégé est perdu et les métadonnées EXIF/GPS
 *   sont supprimées par construction ;
 * - le nom stocké est un UUID généré, jamais le nom d'origine ;
 * - le fichier atterrit dans `storage/app/private` (volume
 *   `app_storage`), servi uniquement via `GET /files/{id}`.
 */
class StoreProofFile
{
    private const ALLOWED_MIMES = [
        'image/jpeg' => ['ext' => 'jpg', 'encode' => 'jpeg'],
        'image/png' => ['ext' => 'png', 'encode' => 'png'],
        'image/webp' => ['ext' => 'webp', 'encode' => 'webp'],
    ];

    /**
     * Dimensions maximales en pixels par côté. 4096 couvre les
     * photos de téléphone (~12 MP) ; au-delà, le décodage GD
     * dépasserait la mémoire allouée (128M) — voir le docblock.
     */
    private const MAX_DIMENSION = 4096;

    /**
     * @return File ligne `files` créée (dans la transaction appelante)
     */
    public function handle(UploadedFile $upload, Mission $mission, User $uploader): File
    {
        $mime = $upload->getMimeType();

        if (! isset(self::ALLOWED_MIMES[$mime])) {
            throw ValidationException::withMessages([
                'proofs' => 'Seules les images JPEG, PNG et WebP sont acceptées.',
            ]);
        }

        $contents = $upload->get();

        // Dimensions lues SANS décoder : getimagesizefromstring ne
        // charge pas les pixels, donc pas de risque de bombe de
        // décompression à ce stade.
        $info = @getimagesizefromstring($contents);

        if ($info === false) {
            throw ValidationException::withMessages([
                'proofs' => 'Le fichier image est illisible ou mal formé.',
            ]);
        }

        if ($info[0] > self::MAX_DIMENSION || $info[1] > self::MAX_DIMENSION) {
            throw ValidationException::withMessages([
                'proofs' => 'Les dimensions de l\'image dépassent le maximum autorisé (4096 px).',
            ]);
        }

        $binary = $this->reencode($contents, $mime);

        $spec = self::ALLOWED_MIMES[$mime];
        $diskPath = sprintf('missions/%s/%s.%s', $mission->id, (string) Str::uuid(), $spec['ext']);

        Storage::disk('local')->put($diskPath, $binary);

        return File::create([
            'owner_id' => $uploader->id,
            'mission_id' => $mission->id,
            // `receipt` pour une course (reçu de courses), `proof`
            // pour les autres types — enum `files.kind` du dictionnaire.
            'kind' => $mission->request->type->value === 'course' ? 'receipt' : 'proof',
            'disk_path' => $diskPath,
            'mime_type' => $mime,
            'size_bytes' => strlen($binary),
            'sha256' => hash('sha256', $binary),
        ]);
    }

    /**
     * Décode puis ré-encode l'image en mémoire : le résultat ne
     * contient que les pixels, jamais les métadonnées d'origine.
     */
    private function reencode(string $contents, string $mime): string
    {
        $image = @imagecreatefromstring($contents);

        if ($image === false) {
            throw ValidationException::withMessages([
                'proofs' => 'Le fichier image est illisible ou mal formé.',
            ]);
        }

        $spec = self::ALLOWED_MIMES[$mime];

        ob_start();
        match ($spec['encode']) {
            'jpeg' => imagejpeg($image, null, 90),
            'png' => imagepng($image, null, 6),
            'webp' => imagewebp($image, null, 90),
        };
        $binary = (string) ob_get_clean();
        imagedestroy($image);

        if ($binary === '') {
            throw new RuntimeException('Ré-encodage GD impossible pour '.$mime.'.');
        }

        return $binary;
    }
}
