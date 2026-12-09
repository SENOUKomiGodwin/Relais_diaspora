<?php

namespace App\Http\Controllers\Requests;

use App\Domains\Requests\Application\SubmitOffer;
use App\Http\Controllers\Controller;
use App\Http\Requests\Requests\StoreOfferPayload;
use App\Http\Resources\OfferResource;
use App\Models\Offer;
use App\Models\ServiceRequest;
use Illuminate\Http\JsonResponse;

/** `POST /api/v1/requests/{id}/offers` : un intervenant validé offre. */
class StoreOfferController extends Controller
{
    public function __construct(private readonly SubmitOffer $submit) {}

    public function __invoke(StoreOfferPayload $request, string $id): JsonResponse
    {
        $model = ServiceRequest::where('id', $id)->firstOrFail();

        $this->authorize('create', [Offer::class, $model]);

        $warnings = [];
        $offer = $this->submit->handle($model, $request->user(), $request->validated(), $warnings);
        $offer->load('provider');

        $response = (new OfferResource($offer))->response()->setStatusCode(201);
        if ($warnings !== []) {
            $response->setData(array_merge($response->getData(true), ['warnings' => $warnings]));
        }

        return $response;
    }
}
