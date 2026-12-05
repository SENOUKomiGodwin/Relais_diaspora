<?php

namespace App\Domains\Requests\Application;

use App\Domains\Requests\Domain\OfferStatus;
use App\Domains\Requests\Domain\RequestStatus;
use App\Models\Offer;
use App\Models\ServiceRequest;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Validation\ValidationException;

/**
 * Cas d'usage : dépôt d'une offre par un intervenant validé.
 *
 * Conditions vérifiées ici (la policy a déjà vérifié le rôle et le
 * statut de validation) :
 * - la demande est au statut `publiee` (409 sinon) ;
 * - le prix proposé ne dépasse pas `budget_max_xof` si la demande en
 *   fixe un (422 — décision à confirmer, voir rapport J3) ;
 * - une seule offre par intervenant et par demande : pré-vérification
 *   pour un 409 propre, et la contrainte UNIQUE (request_id,
 *   provider_id) rattrape la course en 409 aussi.
 */
class SubmitOffer
{
    /**
     * @param  array{price_xof: int, delay_hours: int, message?: string|null}  $data
     */
    public function handle(ServiceRequest $request, User $provider, array $data): Offer
    {
        abort_if($request->status !== RequestStatus::Publiee, 409, 'Cette demande n\'est plus ouverte aux offres.');

        // Plafond budgétaire : une offre au-dessus du budget affiché
        // est refusée (422). À confirmer avec le binôme : on préfère
        // refuser plutôt que laisser le client filtrer lui-même.
        if ($request->budget_max_xof !== null && $data['price_xof'] > $request->budget_max_xof) {
            throw ValidationException::withMessages([
                'price_xof' => 'Le prix proposé dépasse le budget maximum de la demande.',
            ]);
        }

        if ($request->offers()->where('provider_id', $provider->id)->exists()) {
            abort(409, 'Vous avez déjà déposé une offre sur cette demande.');
        }

        try {
            return Offer::create([
                'request_id' => $request->id,
                'provider_id' => $provider->id,
                'price_xof' => $data['price_xof'],
                'delay_hours' => $data['delay_hours'],
                'message' => $data['message'] ?? null,
                'status' => OfferStatus::EnAttente->value,
            ]);
        } catch (QueryException $e) {
            // Perte de course sur l'UNIQUE (request_id, provider_id) :
            // deux requêtes simultanées du même intervenant.
            if ($e->getCode() === '23505') {
                abort(409, 'Vous avez déjà déposé une offre sur cette demande.');
            }

            throw $e;
        }
    }
}
