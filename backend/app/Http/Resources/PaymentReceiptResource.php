<?php

namespace App\Http\Resources;

use App\Models\Payment;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Reçu JSON d'un paiement CLÔTURÉ (`GET /payments/{id}/receipt`).
 * Décision « à confirmer » : reçu JSON plutôt que PDF.
 * `reference` = référence PSP du versement (ou du paiement) ;
 * les parties sont des vues publiques — jamais de coordonnées.
 */
class PaymentReceiptResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var Payment $payment */
        $payment = $this->resource;

        return [
            'reference' => $payment->payout_reference ?? $payment->psp_reference ?? $payment->id,
            'payment_id' => $payment->id,
            'mission_id' => $payment->mission_id,
            'amount_xof' => $payment->amount_xof,
            'currency' => 'XOF',
            'status' => $payment->status->value,
            'payer' => new PublicUserResource($this->whenLoaded('payer')),
            'provider' => new PublicUserResource($this->whenLoaded('mission.provider')),
            'client_confirmed_at' => $payment->client_confirmed_at?->toIso8601String(),
            'provider_confirmed_at' => $payment->provider_confirmed_at?->toIso8601String(),
            'issued_at' => now()->toIso8601String(),
        ];
    }
}
