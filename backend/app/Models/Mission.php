<?php

namespace App\Models;

use App\Domains\Payment\Domain\PaymentStatus;
use App\Domains\Requests\Domain\MissionStatus;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Carbon;

/**
 * Mission créée quand le client accepte une offre (`missions`).
 * `client_id` et `provider_id` sont dénormalisés pour les contrôles
 * de droits sans jointure (dictionnaire de données).
 *
 * @property string $id
 * @property string $request_id
 * @property string $offer_id
 * @property string $client_id
 * @property string $provider_id
 * @property MissionStatus $status
 * @property string|null $delivery_code_hash
 * @property Carbon|null $delivery_code_expires_at
 * @property int $delivery_code_attempts
 * @property Carbon|null $delivered_at
 * @property Carbon|null $confirmed_at
 * @property Carbon|null $cancelled_at
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read ServiceRequest $request
 * @property-read Offer $offer
 * @property-read User $client
 * @property-read User $provider
 * @property-read Collection<int, MissionStep> $steps
 * @property-read Collection<int, Message> $messages
 * @property-read Payment|null $activePayment
 */
#[Fillable([
    'request_id',
    'offer_id',
    'client_id',
    'provider_id',
    'status',
    'delivery_code_hash',
    'delivery_code_expires_at',
    'delivery_code_attempts',
    'delivered_at',
    'confirmed_at',
    'cancelled_at',
])]
class Mission extends Model
{
    use HasUuids;

    /** Demande à l'origine de la mission. */
    /** @return BelongsTo<ServiceRequest, $this> */
    public function request(): BelongsTo
    {
        return $this->belongsTo(ServiceRequest::class, 'request_id');
    }

    /** Offre retenue. */
    /** @return BelongsTo<Offer, $this> */
    public function offer(): BelongsTo
    {
        return $this->belongsTo(Offer::class, 'offer_id');
    }

    /** Client donneur d'ordre. */
    /** @return BelongsTo<User, $this> */
    public function client(): BelongsTo
    {
        return $this->belongsTo(User::class, 'client_id');
    }

    /** Intervenant retenu. */
    /** @return BelongsTo<User, $this> */
    public function provider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'provider_id');
    }

    /** Étapes de la mission (table en ajout seul). */
    /** @return HasMany<MissionStep, $this> */
    public function steps(): HasMany
    {
        return $this->hasMany(MissionStep::class, 'mission_id');
    }

    /** Messages du chat de mission (table en ajout seul). */
    /** @return HasMany<Message, $this> */
    public function messages(): HasMany
    {
        return $this->hasMany(Message::class, 'mission_id');
    }

    /**
     * Paiement ACTIF de la mission (même définition que
     * `InitiatePayment::ensureNoActivePayment` : tout statut sauf
     * `echoue`/`rembourse`). Index unique partiel en base : au plus
     * un seul paiement actif par mission.
     *
     * @return HasOne<Payment, $this>
     */
    public function activePayment(): HasOne
    {
        return $this->hasOne(Payment::class, 'mission_id')
            ->whereNotIn('status', [
                PaymentStatus::Echoue->value,
                PaymentStatus::Rembourse->value,
            ])
            ->latest('created_at');
    }

    /** Vrai si `$user` est l'un des deux participants de la mission. */
    public function isParticipant(User $user): bool
    {
        return $user->id === $this->client_id || $user->id === $this->provider_id;
    }

    protected function casts(): array
    {
        return [
            'status' => MissionStatus::class,
            'delivery_code_expires_at' => 'datetime',
            'delivered_at' => 'datetime',
            'confirmed_at' => 'datetime',
            'cancelled_at' => 'datetime',
        ];
    }
}
