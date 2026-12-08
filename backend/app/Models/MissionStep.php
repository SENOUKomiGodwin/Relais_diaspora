<?php

namespace App\Models;

use App\Domains\Requests\Domain\MissionStatus;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Support\Carbon;

/**
 * Étape de l'historique d'une mission (`mission_steps`).
 * Table en ajout seul : pas de `updated_at`, jamais de modification.
 *
 * @property string $id
 * @property string $mission_id
 * @property MissionStatus $status
 * @property string $actor_id
 * @property string|null $note
 * @property string|null $proof_file_id
 * @property Carbon|null $created_at
 * @property-read Mission $mission
 * @property-read User $actor
 */
#[Fillable([
    'mission_id',
    'status',
    'actor_id',
    'note',
    'proof_file_id',
])]
class MissionStep extends Model
{
    use HasUuids;

    public $timestamps = false;

    /** Mission concernée. */
    /** @return BelongsTo<Mission, $this> */
    public function mission(): BelongsTo
    {
        return $this->belongsTo(Mission::class, 'mission_id');
    }

    /** Utilisateur ayant déclaré l'étape. */
    /** @return BelongsTo<User, $this> */
    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id');
    }

    /**
     * Preuves jointes à l'étape (table de liaison mission_step_files,
     * 0 à 5 fichiers). `proof_file_id` reste la première preuve
     * historique du dictionnaire de données.
     *
     * @return BelongsToMany<File, $this>
     */
    public function files(): BelongsToMany
    {
        return $this->belongsToMany(File::class, 'mission_step_files', 'mission_step_id', 'file_id');
    }

    protected function casts(): array
    {
        return [
            'status' => MissionStatus::class,
            'created_at' => 'datetime',
        ];
    }
}
