<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * Notification reçue du simulateur de prestataire
 * (`webhook_events`). `event_id` unique = idempotence : un webhook
 * rejoué est acquitté (200) sans aucun effet.
 *
 * @property string $id
 * @property string $event_id
 * @property string|null $payment_id
 * @property string $type
 * @property array<string, mixed> $payload
 * @property bool $signature_valid
 * @property Carbon|null $received_at
 * @property Carbon|null $processed_at
 * @property-read Payment|null $payment
 */
#[Fillable([
    'event_id',
    'payment_id',
    'type',
    'payload',
    'signature_valid',
    'received_at',
    'processed_at',
])]
class WebhookEvent extends Model
{
    use HasUuids;

    public $timestamps = false;

    /** @return BelongsTo<Payment, $this> */
    public function payment(): BelongsTo
    {
        return $this->belongsTo(Payment::class, 'payment_id');
    }

    protected function casts(): array
    {
        return [
            'payload' => 'array',
            'signature_valid' => 'boolean',
            'received_at' => 'datetime',
            'processed_at' => 'datetime',
        ];
    }
}
