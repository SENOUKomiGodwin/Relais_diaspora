<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * Ligne d'article d'une demande de course (`request_items`).
 * Montants en entiers XOF, jamais de flottant (ADR-004).
 *
 * @property string $id
 * @property string $request_id
 * @property string $label
 * @property int $quantity
 * @property int|null $unit_price_max_xof
 * @property Carbon|null $created_at
 * @property-read ServiceRequest $request
 */
#[Fillable([
    'request_id',
    'label',
    'quantity',
    'unit_price_max_xof',
])]
class RequestItem extends Model
{
    use HasUuids;

    public $timestamps = false;

    /** Demande parente. */
    /** @return BelongsTo<ServiceRequest, $this> */
    public function request(): BelongsTo
    {
        return $this->belongsTo(ServiceRequest::class, 'request_id');
    }

    protected function casts(): array
    {
        return [
            'quantity' => 'integer',
            'unit_price_max_xof' => 'integer',
            'created_at' => 'datetime',
        ];
    }
}
