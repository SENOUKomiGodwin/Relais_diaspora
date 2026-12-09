<?php

namespace App\Http\Resources;

use App\Models\Dispute;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Litige sur un paiement. `reason` est le motif MASQUÉ par le
 * moteur de détection — l'original n'est jamais stocké.
 * `comment` est la décision du responsable (obligatoire,
 * tracée dans audit_logs).
 */
class DisputeResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var Dispute $dispute */
        $dispute = $this->resource;

        return [
            'id' => $dispute->id,
            'payment_id' => $dispute->payment_id,
            'reason' => $dispute->reason,
            'status' => $dispute->status,
            'decision' => $dispute->decision,
            'comment' => $dispute->comment,
            'payment' => $this->whenLoaded('payment', fn () => [
                'id' => $dispute->payment->id,
                'mission_id' => $dispute->payment->mission_id,
                'amount_xof' => $dispute->payment->amount_xof,
                'status' => $dispute->payment->status->value,
                'payer' => $dispute->payment->relationLoaded('payer')
                    ? new PublicUserResource($dispute->payment->payer)
                    : null,
            ]),
            'opened_by' => new PublicUserResource($this->whenLoaded('opener')),
            'decided_by' => new PublicUserResource($this->whenLoaded('decider')),
            'decided_at' => $dispute->decided_at?->toIso8601String(),
            'created_at' => $dispute->created_at?->toIso8601String(),
        ];
    }
}
