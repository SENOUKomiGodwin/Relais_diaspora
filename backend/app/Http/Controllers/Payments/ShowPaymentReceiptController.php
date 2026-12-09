<?php

namespace App\Http\Controllers\Payments;

use App\Http\Controllers\Controller;
use App\Http\Resources\PaymentReceiptResource;
use App\Models\Payment;

/**
 * `GET /api/v1/payments/{id}/receipt` : reçu JSON (référence,
 * montant XOF, dates, parties via PublicUserResource) —
 * disponible UNIQUEMENT pour un paiement `cloture` (409 sinon).
 * Décision « à confirmer » : JSON plutôt que PDF.
 */
class ShowPaymentReceiptController extends Controller
{
    public function __invoke(string $id): PaymentReceiptResource
    {
        $payment = Payment::where('id', $id)->firstOrFail();

        $this->authorize('view', $payment);

        abort_unless($payment->status->value === 'cloture', 409, 'Le reçu n\'est disponible qu\'après la clôture du paiement.');

        return new PaymentReceiptResource(
            $payment->load(['payer', 'mission.provider']),
        );
    }
}
