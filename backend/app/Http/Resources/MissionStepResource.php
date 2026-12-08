<?php

namespace App\Http\Resources;

use App\Models\MissionStep;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** Étape de l'historique d'une mission. */
class MissionStepResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var MissionStep $step */
        $step = $this->resource;

        return [
            'id' => $step->id,
            'status' => $step->status->value,
            'actor' => new PublicUserResource($this->whenLoaded('actor')),
            'note' => $step->note,
            'proofs' => FileResource::collection($this->whenLoaded('files')),
            'created_at' => $step->created_at?->toIso8601String(),
        ];
    }
}
