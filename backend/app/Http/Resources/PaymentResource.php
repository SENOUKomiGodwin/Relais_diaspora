<?php

namespace App\Http\Resources;

use App\Models\Payment;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Paiement avec séquestre simulé. `amount_xof` est le montant
 * serveur (prix de l'offre retenue) — jamais celui de la
 * requête. Les parties sont des vues publiques (id, pseudo,
 * rôle) : jamais de coordonnées.
 */
class PaymentResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var Payment $payment */
        $payment = $this->resource;

        return [
            'id' => $payment->id,
            'mission_id' => $payment->mission_id,
            'amount_xof' => $payment->amount_xof,
            'currency' => 'XOF',
            'status' => $payment->status->value,
            'payer' => new PublicUserResource($this->whenLoaded('payer')),
            'client_confirmed_at' => $payment->client_confirmed_at?->toIso8601String(),
            'provider_confirmed_at' => $payment->provider_confirmed_at?->toIso8601String(),
            'confirmation_deadline_at' => $payment->confirmation_deadline_at?->toIso8601String(),
            'dispute' => $this->whenLoaded('dispute', fn () => $payment->dispute === null ? null : [
                'id' => $payment->dispute->id,
                'status' => $payment->dispute->status,
                'decision' => $payment->dispute->decision,
            ]),
            'created_at' => $payment->created_at?->toIso8601String(),
        ];
    }
}
