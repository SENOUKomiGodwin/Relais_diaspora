<?php

namespace App\Domains\Requests\Application;

use App\Domains\Requests\Domain\MissionStatus;
use App\Domains\Requests\Domain\OfferStatus;
use App\Domains\Requests\Domain\RequestStatus;
use App\Models\Mission;
use App\Models\Offer;
use App\Models\ServiceRequest;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Cas d'usage : le client auteur choisit une offre.
 *
 * TOUT se passe dans UNE transaction avec `lockForUpdate` sur la
 * ligne de la demande :
 * 1. la demande doit être `publiee`, l'offre doit lui appartenir et
 *    être `en_attente` (sinon 409) ;
 * 2. l'offre choisie passe à `acceptee`, les autres offres
 *    `en_attente` de la demande passent à `refusee` ;
 * 3. la demande passe à `attribuee` ;
 * 4. la mission est créée (statut `attribuee`) AVEC sa première
 *    étape `mission_steps` (acteur = le client) — règle « une
 *    mission a au moins une étape », dans la même transaction.
 *
 * Verrouiller la demande sérialise les acceptations simultanées :
 * la seconde attend le commit de la première, relit le statut
 * `attribuee` et échoue en 409 — une seule mission est créée.
 */
class AcceptOffer
{
    public function handle(ServiceRequest $request, Offer $offer, User $client): Mission
    {
        return DB::transaction(function () use ($request, $offer, $client) {
            // Verrou pessimiste : toute autre transaction qui touche
            // cette demande attend la fin de celle-ci.
            $locked = ServiceRequest::whereKey($request->id)->lockForUpdate()->firstOrFail();

            $currentOffer = Offer::whereKey($offer->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== RequestStatus::Publiee) {
                abort(409, 'Cette demande a déjà été attribuée ou n\'est plus ouverte.');
            }

            if ($currentOffer->request_id !== $locked->id) {
                // Défense en profondeur : le contrôleur a déjà filtré
                // par request_id, mais on revérifie sous verrou.
                abort(409, 'Cette offre ne concerne pas cette demande.');
            }

            if ($currentOffer->status !== OfferStatus::EnAttente) {
                abort(409, 'Cette offre n\'est plus disponible.');
            }

            // L'offre retenue, puis le refus des autres offres
            // encore en attente sur la même demande.
            $currentOffer->forceFill(['status' => OfferStatus::Acceptee->value])->save();

            Offer::where('request_id', $locked->id)
                ->whereKeyNot($currentOffer->id)
                ->where('status', OfferStatus::EnAttente->value)
                ->update(['status' => OfferStatus::Refusee->value]);

            $locked->forceFill(['status' => RequestStatus::Attribuee->value])->save();

            $mission = Mission::create([
                'request_id' => $locked->id,
                'offer_id' => $currentOffer->id,
                'client_id' => $client->id,
                'provider_id' => $currentOffer->provider_id,
                'status' => MissionStatus::Attribuee->value,
            ]);

            // Première étape : l'attribution, déclarée par le client.
            $mission->steps()->create([
                'status' => MissionStatus::Attribuee->value,
                'actor_id' => $client->id,
            ]);

            return $mission->load(['client', 'provider', 'request.client', 'request.items', 'offer.provider', 'steps.actor']);
        });
    }
}
