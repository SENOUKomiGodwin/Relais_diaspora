<?php

namespace App\Domains\Requests\Application;

use App\Domains\Requests\Domain\OfferStatus;
use App\Domains\Requests\Domain\RequestStatus;
use App\Domains\Requests\Domain\RequestType;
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
 * - le prix proposé ne dépasse pas `budget_max_xof` UNIQUEMENT
 *   pour une demande de type `course` (422 — décision confirmée
 *   avec le binôme en J4 : pour service, maison et construction
 *   le budget est indicatif et une offre peut le dépasser) ;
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

        // Plafond budgétaire : réservé aux courses (le client paie
        // les articles un par un). Pour les autres types le budget
        // est indicatif : l'offre peut le dépasser, le client
        // tranche en connaissance de cause.
        if ($request->type === RequestType::Course
            && $request->budget_max_xof !== null
            && $data['price_xof'] > $request->budget_max_xof) {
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
