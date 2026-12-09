<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * Message du chat de mission (`messages`).
 *
 * `body` contient la version MASQUÉE uniquement : le texte original
 * n'est jamais conservé (ADR-003). Table en ajout seul : pas de
 * `updated_at`, messages ni modifiables ni supprimables (J5).
 *
 * @property string $id
 * @property string $mission_id
 * @property string $sender_id
 * @property string $body
 * @property bool $was_masked
 * @property string|null $detection_id
 * @property Carbon|null $created_at
 * @property-read Mission $mission
 * @property-read User $sender
 * @property-read Detection|null $detection
 */
#[Fillable([
    'mission_id',
    'sender_id',
    'body',
    'was_masked',
    'detection_id',
])]
class Message extends Model
{
    use HasUuids;

    public $timestamps = false;

    /** Mission du chat. */
    /** @return BelongsTo<Mission, $this> */
    public function mission(): BelongsTo
    {
        return $this->belongsTo(Mission::class, 'mission_id');
    }

    /** Expéditeur du message. */
    /** @return BelongsTo<User, $this> */
    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sender_id');
    }

    /** Détection ayant produit le masquage (null si `pass`). */
    /** @return BelongsTo<Detection, $this> */
    public function detection(): BelongsTo
    {
        return $this->belongsTo(Detection::class, 'detection_id');
    }

    protected function casts(): array
    {
        return [
            'was_masked' => 'boolean',
            'created_at' => 'datetime',
        ];
    }
}
