<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * Session d'appel LiveKit sur une mission. Le jeton n'est JAMAIS
 * stocké ; `room_name` est un UUID non devinable ; `ended_at` est
 * renseigné par le webhook `room_finished` de LiveKit.
 * Pas de timestamps : la table n'a que `started_at`/`ended_at`
 * (dictionnaire de données).
 *
 * @property string $id
 * @property string $mission_id
 * @property string $room_name
 * @property string $started_by
 * @property Carbon $started_at
 * @property Carbon|null $ended_at
 */
class CallSession extends Model
{
    use HasUuids;

    public $timestamps = false;

    protected $fillable = [
        'mission_id',
        'room_name',
        'started_by',
        'started_at',
        'ended_at',
    ];

    protected function casts(): array
    {
        return [
            'started_at' => 'datetime',
            'ended_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Mission, $this> */
    public function mission(): BelongsTo
    {
        return $this->belongsTo(Mission::class);
    }

    /** @return BelongsTo<User, $this> */
    public function starter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'started_by');
    }
}
