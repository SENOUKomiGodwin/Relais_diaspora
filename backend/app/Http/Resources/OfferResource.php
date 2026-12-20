<?php

namespace App\Http\Resources;

use App\Models\Offer;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Vue d'une offre. L'intervenant n'est exposé que via
 * PublicUserResource (id, pseudo, rôle) — jamais de contact.
 */
class OfferResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var Offer $offer */
        $offer = $this->resource;

        return [
            'id' => $offer->id,
            'request_id' => $offer->request_id,
            'mission_id' => $offer->mission_id,
            'provider' => new PublicUserResource($this->whenLoaded('provider')),
            'price_xof' => $offer->price_xof,
            'delay_hours' => $offer->delay_hours,
            'message' => $offer->message,
            'status' => $offer->status->value,
            'created_at' => $offer->created_at?->toIso8601String(),
        ];
    }
}
