<?php

namespace App\Policies;

use App\Models\Offer;
use App\Models\ServiceRequest;
use App\Models\User;

/**
 * Droits par objet sur les offres.
 */
class OfferPolicy
{
    /**
     * Déposer une offre : intervenant validé uniquement. Le statut
     * de la demande n'est PAS vérifié ici : une offre sur une
     * demande non `publiee` doit répondre 409 (règle métier de
     * SubmitOffer), pas 403 (problème de droits).
     */
    public function create(User $user, ServiceRequest $request): bool
    {
        return $user->isValidatedProvider();
    }

    /**
     * Lire les offres d'une demande : le client auteur voit tout,
     * le back-office voit tout, tout intervenant validé peut lire
     * la route — mais le contrôleur ne lui renvoie que SES offres,
     * donc une liste vide (200) s'il n'en a pas déposé (décision
     * confirmée avec le binôme en J4 : la route n'est plus un
     * oracle d'existence des offres concurrentes, elle renvoie
     * toujours du vide pour un intervenant sans offre).
     */
    public function viewAny(User $user, ServiceRequest $request): bool
    {
        if ($user->id === $request->client_id || $user->role->isBackoffice()) {
            return true;
        }

        return $user->isValidatedProvider();
    }

    /** Accepter une offre : le client auteur de la demande. */
    public function accept(User $user, Offer $offer): bool
    {
        return $user->id === $offer->request->client_id && $user->role->value === 'client';
    }
}
