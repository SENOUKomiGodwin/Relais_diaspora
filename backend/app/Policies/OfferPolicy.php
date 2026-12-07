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
     * le back-office voit tout, un intervenant validé ne voit la
     * liste que s'il a déposé une offre sur cette demande (la
     * liste révèle les prix des concurrents). Dans tous les cas,
     * le contrôleur ne renvoie à un intervenant que SES offres.
     */
    public function viewAny(User $user, ServiceRequest $request): bool
    {
        if ($user->id === $request->client_id || $user->role->isBackoffice()) {
            return true;
        }

        return $user->isValidatedProvider()
            && $request->offers()->where('provider_id', $user->id)->exists();
    }

    /** Accepter une offre : le client auteur de la demande. */
    public function accept(User $user, Offer $offer): bool
    {
        return $user->id === $offer->request->client_id && $user->role->value === 'client';
    }
}
