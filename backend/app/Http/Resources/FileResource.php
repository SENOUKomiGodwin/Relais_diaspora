<?php

namespace App\Http\Resources;

use App\Models\File;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Vue publique d'un fichier privé : identifiants et métadonnées
 * seulement. `disk_path` n'existe VOLONTAIREMENT pas ici — le
 * téléchargement passe par `GET /files/{id}` après contrôle des
 * droits (MissionFilePolicy).
 */
class FileResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var File $file */
        $file = $this->resource;

        return [
            'id' => $file->id,
            'kind' => $file->kind,
            'mime_type' => $file->mime_type,
            'size_bytes' => $file->size_bytes,
            'created_at' => $file->created_at?->toIso8601String(),
        ];
    }
}
