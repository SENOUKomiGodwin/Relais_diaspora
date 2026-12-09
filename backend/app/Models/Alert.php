<?php

namespace App\Models;

use App\Domains\Moderation\Domain\AlertReason;
use App\Domains\Moderation\Domain\AlertStatus;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * Alerte back-office issue du moteur de détection (`alerts`).
 * Table en ajout seul pour le cycle de vie : `handled_by`,
 * `handled_at` et `resolution` sont renseignés au traitement.
 *
 * @property string $id
 * @property string|null $detection_id
 * @property string $user_id
 * @property string|null $payment_id
 * @property AlertReason $reason
 * @property AlertStatus $status
 * @property string|null $handled_by
 * @property Carbon|null $handled_at
 * @property string|null $resolution
 * @property Carbon|null $created_at
 * @property-read Detection|null $detection
 * @property-read User $user
 * @property-read User|null $handler
 */
#[Fillable([
    'detection_id',
    'user_id',
    'payment_id',
    'reason',
    'status',
    'handled_by',
    'handled_at',
    'resolution',
])]
class Alert extends Model
{
    use HasUuids;

    public $timestamps = false;

    /** Détection à l'origine de l'alerte (null pour `recidive`). */
    /** @return BelongsTo<Detection, $this> */
    public function detection(): BelongsTo
    {
        return $this->belongsTo(Detection::class, 'detection_id');
    }

    /** Utilisateur concerné par l'alerte. */
    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /** Paiement concerné (J6 : alerte de retard de confirmation). */
    /** @return BelongsTo<Payment, $this> */
    public function payment(): BelongsTo
    {
        return $this->belongsTo(Payment::class, 'payment_id');
    }

    /** Responsable/admin ayant pris l'alerte en charge. */
    /** @return BelongsTo<User, $this> */
    public function handler(): BelongsTo
    {
        return $this->belongsTo(User::class, 'handled_by');
    }

    protected function casts(): array
    {
        return [
            'reason' => AlertReason::class,
            'status' => AlertStatus::class,
            'handled_at' => 'datetime',
            'created_at' => 'datetime',
        ];
    }
}
