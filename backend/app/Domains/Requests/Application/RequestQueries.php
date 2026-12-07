<?php

namespace App\Domains\Requests\Application;

use App\Models\ServiceRequest;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;

/**
 * Point d'entrée unique pour lire la liste des demandes.
 * Centralise la règle de visibilité (qui voit quoi) pour que le
 * contrôleur reste mince et qu'aucune règle métier ne s'échappe
 * dans la couche HTTP.
 */
class RequestQueries
{
    /**
     * Liste paginable des demandes visibles par `$user`, avec les
     * filtres `type` et `status` validés en amont.
     *
     * Un intervenant non validé est refusé en 403 : il n'a rien à
     * faire dans le moteur de demandes tant que son profil n'est
     * pas validé par un responsable.
     *
     * @param  array{type?: string, status?: string}  $filters
     * @return Builder<ServiceRequest>
     */
    public function visibleTo(User $user, array $filters = []): Builder
    {
        if ($user->role->value === 'intervenant' && ! $user->isValidatedProvider()) {
            abort(403, 'Votre compte intervenant doit être validé pour accéder aux demandes.');
        }

        $query = ServiceRequest::visibleTo($user)
            ->with(['client', 'mission']) // mission : règle address_private
            ->withCount('offers')
            ->latest();

        if (isset($filters['type'])) {
            $query->where('type', $filters['type']);
        }

        if (isset($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        return $query;
    }
}
