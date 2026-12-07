<?php

namespace App\Policies;

use App\Models\ServiceRequest;
use App\Models\User;

/**
 * Droits par objet sur une demande (en plus du middleware `role`
 * et de la visibilité de RequestQueries pour les listes).
 */
class ServiceRequestPolicy
{
    /** Qui peut publier une demande : uniquement un client. */
    public function create(User $user): bool
    {
        return $user->role->value === 'client';
    }

    /**
     * Qui voit le détail : le client auteur, un intervenant validé
     * (demande publiée ou où il a déjà offert), ou le back-office.
     * La logique est partagée avec la liste via visibleTo().
     */
    public function view(User $user, ServiceRequest $request): bool
    {
        return $request->isVisibleTo($user);
    }

    /** Seul le client auteur peut annuler sa demande. */
    public function cancel(User $user, ServiceRequest $request): bool
    {
        return $user->id === $request->client_id && $user->role->value === 'client';
    }
}
