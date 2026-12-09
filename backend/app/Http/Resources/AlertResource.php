<?php

namespace App\Http\Resources;

use App\Models\Alert;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Alerte back-office. Contexte minimal : règles déclenchées,
 * score, type de source — JAMAIS le texte inspecté (ni original
 * ni masqué), conformément à la spec J5.
 */
class AlertResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var Alert $alert */
        $alert = $this->resource;

        return [
            'id' => $alert->id,
            'reason' => $alert->reason->value,
            'status' => $alert->status->value,
            'user' => new PublicUserResource($this->whenLoaded('user')),
            'detection' => $this->whenLoaded('detection', fn () => [
                'score' => $alert->detection->score,
                'decision' => $alert->detection->decision->value,
                'rules' => $alert->detection->rules,
                'source_type' => $alert->detection->source_type,
                'created_at' => $alert->detection->created_at?->toIso8601String(),
            ]),
            'resolution' => $alert->resolution,
            'handled_by' => new PublicUserResource($this->whenLoaded('handler')),
            'handled_at' => $alert->handled_at?->toIso8601String(),
            'created_at' => $alert->created_at?->toIso8601String(),
        ];
    }
}
