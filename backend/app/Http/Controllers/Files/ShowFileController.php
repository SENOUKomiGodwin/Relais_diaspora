<?php

namespace App\Http\Controllers\Files;

use App\Http\Controllers\Controller;
use App\Models\File;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * `GET /api/v1/files/{id}` : téléchargement d'un fichier privé.
 *
 * Le contenu n'est JAMAIS exposé publiquement : le disque `local`
 * est privé (volume `app_storage`) et cette route vérifie les
 * droits par objet (MissionFilePolicy — les deux participants de
 * la mission, ou l'auteur hors mission) avant de streamer.
 * `Content-Type` est la valeur contrôlée en base et
 * `X-Content-Type-Options: nosniff` empêche le navigateur
 * d'interpréter un contenu détourné.
 */
class ShowFileController extends Controller
{
    public function __invoke(string $id): StreamedResponse
    {
        $file = File::where('id', $id)->firstOrFail();

        $this->authorize('view', $file);

        abort_unless(Storage::disk('local')->exists($file->disk_path), 404);

        return response()->stream(function () use ($file) {
            $stream = Storage::disk('local')->readStream($file->disk_path);
            fpassthru($stream);
            if (is_resource($stream)) {
                fclose($stream);
            }
        }, 200, [
            'Content-Type' => $file->mime_type,
            'Content-Length' => (string) $file->size_bytes,
            'X-Content-Type-Options' => 'nosniff',
            // Nom généré (UUID), jamais le nom d'origine.
            'Content-Disposition' => 'inline; filename="'.basename($file->disk_path).'"',
        ]);
    }
}
