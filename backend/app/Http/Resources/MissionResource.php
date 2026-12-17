<?php

namespace App\Http\Resources;

use App\Models\Mission;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Vue d'une mission, réservée à ses deux participants.
 * La demande associée est incluse via RequestResource : la règle
 * d'`address_private` s'y applique (le provider de la mission est
 * autorisé à la voir, le client toujours).
 */
class MissionResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var Mission $mission */
        $mission = $this->resource;

        return [
            'id' => $mission->id,
            'status' => $mission->status->value,
            'client' => new PublicUserResource($this->whenLoaded('client')),
            'provider' => new PublicUserResource($this->whenLoaded('provider')),
            'request' => new RequestResource($this->whenLoaded('request')),
            'offer' => new OfferResource($this->whenLoaded('offer')),
            'steps' => MissionStepResource::collection($this->whenLoaded('steps')),
            'payment' => $mission->activePayment === null
                ? null
                : new MissionPaymentResource($mission->activePayment),
            'created_at' => $mission->created_at?->toIso8601String(),
        ];
    }
}
