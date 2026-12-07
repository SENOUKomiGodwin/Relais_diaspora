<?php

namespace App\Http\Controllers\Requests;

use App\Domains\Requests\Application\AcceptOffer;
use App\Http\Controllers\Controller;
use App\Http\Resources\MissionResource;
use App\Models\Offer;
use App\Models\ServiceRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * `POST /api/v1/requests/{id}/offers/{offerId}/accept` :
 * le client auteur choisit une offre, la mission est créée.
 * Réponse 201 avec la mission complète.
 */
class AcceptOfferController extends Controller
{
    public function __construct(private readonly AcceptOffer $accept) {}

    public function __invoke(Request $request, string $id, string $offerId): JsonResponse
    {
        $model = ServiceRequest::where('id', $id)->firstOrFail();

        // L'offre doit appartenir à CETTE demande : une offre d'une
        // autre demande est introuvable ici → 404 (on ne révèle pas
        // son existence ailleurs).
        $offer = Offer::where('request_id', $model->id)
            ->where('id', $offerId)
            ->firstOrFail();

        $this->authorize('accept', $offer);

        return (new MissionResource($this->accept->handle($model, $offer, $request->user())))
            ->response()
            ->setStatusCode(201);
    }
}
