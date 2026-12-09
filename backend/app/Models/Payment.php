<?php

namespace App\Models;

use App\Domains\Payment\Domain\PaymentStatus;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Carbon;

/**
 * Paiement avec séquestre simulé (`payments`).
 *
 * `idempotency_key` unique : un double clic ou un rejeu client
 * renvoie le MÊME paiement. L'index unique partiel
 * `one_active_payment_per_mission` garantit un seul paiement actif
 * par mission (les `echoue`/`rembourse` restent en historique).
 *
 * @property string $id
 * @property string $mission_id
 * @property string $payer_id
 * @property int $amount_xof
 * @property PaymentStatus $status
 * @property string $idempotency_key
 * @property string|null $psp_reference
 * @property string|null $payout_reference
 * @property Carbon|null $client_confirmed_at
 * @property Carbon|null $provider_confirmed_at
 * @property Carbon|null $confirmation_deadline_at
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read Mission $mission
 * @property-read User $payer
 */
#[Fillable([
    'mission_id',
    'payer_id',
    'amount_xof',
    'status',
    'idempotency_key',
    'psp_reference',
    'payout_reference',
    'client_confirmed_at',
    'provider_confirmed_at',
    'confirmation_deadline_at',
])]
class Payment extends Model
{
    use HasUuids;

    /** Mission payée. */
    /** @return BelongsTo<Mission, $this> */
    public function mission(): BelongsTo
    {
        return $this->belongsTo(Mission::class, 'mission_id');
    }

    /** Client payeur. */
    /** @return BelongsTo<User, $this> */
    public function payer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'payer_id');
    }

    /** Écritures du journal (ajout seul). */
    /** @return HasMany<LedgerEntry, $this> */
    public function ledgerEntries(): HasMany
    {
        return $this->hasMany(LedgerEntry::class, 'payment_id');
    }

    /** Événements webhook reçus pour ce paiement. */
    /** @return HasMany<WebhookEvent, $this> */
    public function webhookEvents(): HasMany
    {
        return $this->hasMany(WebhookEvent::class, 'payment_id');
    }

    /** Litige éventuel (au plus un par paiement). */
    /** @return HasOne<Dispute, $this> */
    public function dispute(): HasOne
    {
        return $this->hasOne(Dispute::class, 'payment_id');
    }

    protected function casts(): array
    {
        return [
            'status' => PaymentStatus::class,
            'amount_xof' => 'integer',
            'client_confirmed_at' => 'datetime',
            'provider_confirmed_at' => 'datetime',
            'confirmation_deadline_at' => 'datetime',
        ];
    }
}
