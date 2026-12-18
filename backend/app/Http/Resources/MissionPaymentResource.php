<?php

namespace App\Http\Resources;

use App\Models\Payment;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Paiement actif d'une mission, embarqué dans `MissionResource`.
 * Vue minimale (id, statut, montant) : aucune donnée personnelle —
 * la mission elle-même n'est déjà visible que des deux
 * participants.
 */
class MissionPaymentResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var Payment $payment */
        $payment = $this->resource;

        return [
            'id' => $payment->id,
            'status' => $payment->status->value,
            'amount_xof' => $payment->amount_xof,
        ];
    }
}
