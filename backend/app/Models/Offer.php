<?php

namespace App\Models;

use App\Domains\Requests\Domain\OfferStatus;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Carbon;

/**
 * Offre déposée par un intervenant sur une demande (`offers`).
 * Une seule offre par intervenant et par demande (UNIQUE en base).
 *
 * @property string $id
 * @property string $request_id
 * @property string $provider_id
 * @property int $price_xof
 * @property int $delay_hours
 * @property string|null $message
 * @property OfferStatus $status
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read ServiceRequest $request
 * @property-read User $provider
 */
#[Fillable([
    'request_id',
    'provider_id',
    'price_xof',
    'delay_hours',
    'message',
    'status',
])]
class Offer extends Model
{
    use HasUuids;

    /** Demande sur laquelle porte l'offre. */
    /** @return BelongsTo<ServiceRequest, $this> */
    public function request(): BelongsTo
    {
        return $this->belongsTo(ServiceRequest::class, 'request_id');
    }

    /** Intervenant auteur de l'offre. */
    /** @return BelongsTo<User, $this> */
    public function provider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'provider_id');
    }

    /** Mission éventuellement créée à partir de cette offre. */
    /** @return HasOne<Mission, $this> */
    public function mission(): HasOne
    {
        return $this->hasOne(Mission::class, 'offer_id');
    }

    protected function casts(): array
    {
        return [
            'price_xof' => 'integer',
            'delay_hours' => 'integer',
            'status' => OfferStatus::class,
        ];
    }
}
