<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Support\Carbon;

/**
 * Fichier privé (`files`) : preuve, reçu, pièce d'identité ou rapport.
 * `disk_path` reste interne : aucune ressource JSON ne l'expose,
 * le téléchargement passe par `GET /files/{id}` après contrôle
 * des droits (MissionFilePolicy).
 *
 * @property string $id
 * @property string $owner_id
 * @property string|null $mission_id
 * @property string $kind
 * @property string $disk_path
 * @property string $mime_type
 * @property int $size_bytes
 * @property string $sha256
 * @property Carbon|null $created_at
 * @property-read User $owner
 * @property-read Mission|null $mission
 * @property-read Collection<int, MissionStep> $steps
 */
#[Fillable([
    'owner_id',
    'mission_id',
    'kind',
    'disk_path',
    'mime_type',
    'size_bytes',
    'sha256',
])]
class File extends Model
{
    use HasUuids;

    public $timestamps = false;

    /** Auteur du dépôt. */
    /** @return BelongsTo<User, $this> */
    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    /** Mission concernée (NULL pour les fichiers hors mission). */
    /** @return BelongsTo<Mission, $this> */
    public function mission(): BelongsTo
    {
        return $this->belongsTo(Mission::class, 'mission_id');
    }

    /** Étapes auxquelles ce fichier est joint (table mission_step_files). */
    /** @return BelongsToMany<MissionStep, $this> */
    public function steps(): BelongsToMany
    {
        return $this->belongsToMany(MissionStep::class, 'mission_step_files', 'file_id', 'mission_step_id');
    }

    protected function casts(): array
    {
        return [
            'size_bytes' => 'integer',
            'created_at' => 'datetime',
        ];
    }
}
