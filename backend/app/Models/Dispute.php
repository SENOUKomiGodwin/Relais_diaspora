<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * Litige sur un paiement (`disputes`). Au plus un par paiement
 * (contrainte UNIQUE). Le `reason` est le texte MASQUÉ par le
 * moteur de détection — l'original n'est jamais conservé.
 *
 * @property string $id
 * @property string $payment_id
 * @property string $opened_by
 * @property string $reason
 * @property string $status
 * @property string|null $decision
 * @property string|null $decided_by
 * @property Carbon|null $decided_at
 * @property string|null $comment
 * @property Carbon|null $created_at
 * @property-read Payment $payment
 * @property-read User $opener
 * @property-read User|null $decider
 */
#[Fillable([
    'payment_id',
    'opened_by',
    'reason',
    'status',
    'decision',
    'decided_by',
    'decided_at',
    'comment',
])]
class Dispute extends Model
{
    use HasUuids;

    public $timestamps = false;

    /** @return BelongsTo<Payment, $this> */
    public function payment(): BelongsTo
    {
        return $this->belongsTo(Payment::class, 'payment_id');
    }

    /** Auteur du litige. */
    /** @return BelongsTo<User, $this> */
    public function opener(): BelongsTo
    {
        return $this->belongsTo(User::class, 'opened_by');
    }

    /** Responsable ayant tranché. */
    /** @return BelongsTo<User, $this> */
    public function decider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decided_by');
    }

    protected function casts(): array
    {
        return [
            'decided_at' => 'datetime',
            'created_at' => 'datetime',
        ];
    }
}
