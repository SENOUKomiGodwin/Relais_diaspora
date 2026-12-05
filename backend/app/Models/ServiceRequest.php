<?php

namespace App\Models;

use App\Domains\Requests\Domain\RequestStatus;
use App\Domains\Requests\Domain\RequestType;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Carbon;

/**
 * Demande publiée par un client (table `requests`).
 *
 * Le modèle s'appelle `ServiceRequest` et non `Request` pour éviter la
 * collision avec `Illuminate\Http\Request` (classe de base de toutes
 * les requêtes HTTP) — le nom court `Request` serait ambigu partout
 * où les deux sont importés.
 *
 * `address_private` est une donnée sensible : elle n'est exposée que
 * dans RequestResource, et seulement au client auteur et à
 * l'intervenant de la mission après attribution.
 *
 * @property string $id
 * @property string $client_id
 * @property RequestType $type
 * @property string $title
 * @property string $description
 * @property string $location_public
 * @property string|null $address_private
 * @property Carbon|null $deadline_at
 * @property int|null $budget_max_xof
 * @property RequestStatus $status
 * @property array<string, mixed> $details
 * @property-read User $client
 * @property-read Collection<int, RequestItem> $items
 * @property-read Collection<int, Offer> $offers
 * @property-read Mission|null $mission
 */
#[Fillable([
    'client_id',
    'type',
    'title',
    'description',
    'location_public',
    'address_private',
    'deadline_at',
    'budget_max_xof',
    'status',
    'details',
])]
class ServiceRequest extends Model
{
    use HasUuids;

    protected $table = 'requests';

    /** Client auteur de la demande. */
    /** @return BelongsTo<User, $this> */
    public function client(): BelongsTo
    {
        return $this->belongsTo(User::class, 'client_id');
    }

    /** Lignes d'articles (courses uniquement). */
    /** @return HasMany<RequestItem, $this> */
    public function items(): HasMany
    {
        return $this->hasMany(RequestItem::class, 'request_id');
    }

    /** Offres déposées par les intervenants. */
    /** @return HasMany<Offer, $this> */
    public function offers(): HasMany
    {
        return $this->hasMany(Offer::class, 'request_id');
    }

    /** Mission créée à l'attribution (au plus une, contrainte UNIQUE). */
    /** @return HasOne<Mission, $this> */
    public function mission(): HasOne
    {
        return $this->hasOne(Mission::class, 'request_id');
    }

    /**
     * Restreint la liste aux demandes visibles par `$user` :
     * - client : uniquement les siennes ;
     * - intervenant validé : les `publiee` + celles où il a une offre ;
     * - intervenant non validé : liste vide (le 403 est géré en amont
     *   par RequestQueries, qui est le seul point d'entrée de liste) ;
     * - responsable/admin : aucune restriction.
     *
     * @param  Builder<ServiceRequest>  $query
     * @return Builder<ServiceRequest>
     */
    public function scopeVisibleTo(Builder $query, User $user): Builder
    {
        if ($user->role->isBackoffice()) {
            return $query;
        }

        if ($user->role->value === 'client') {
            return $query->where('client_id', $user->id);
        }

        // Intervenant : demandes publiées + celles où il a déjà offert.
        return $query->where(function (Builder $q) use ($user) {
            $q->where('status', RequestStatus::Publiee->value)
                ->orWhereHas('offers', fn (Builder $o) => $o->where('provider_id', $user->id));
        });
    }

    /**
     * Une demande est-elle visible par `$user` en détail ?
     * Mêmes règles que scopeVisibleTo, appliquées à une instance.
     * Nom distinct de `visibleTo` (scope de requête) pour éviter
     * toute ambiguïté.
     */
    public function isVisibleTo(User $user): bool
    {
        if ($user->id === $this->client_id || $user->role->isBackoffice()) {
            return true;
        }

        if ($user->role->value !== 'intervenant' || ! $user->isValidatedProvider()) {
            return false;
        }

        return $this->status === RequestStatus::Publiee
            || $this->offers()->where('provider_id', $user->id)->exists();
    }

    protected function casts(): array
    {
        return [
            'type' => RequestType::class,
            'status' => RequestStatus::class,
            'details' => 'array',
            'deadline_at' => 'datetime',
            'budget_max_xof' => 'integer',
        ];
    }
}
