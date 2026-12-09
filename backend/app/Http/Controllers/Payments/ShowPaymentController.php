<?php

namespace App\Http\Controllers\Payments;

use App\Http\Controllers\Controller;
use App\Http\Resources\PaymentResource;
use App\Models\Payment;

/**
 * `GET /api/v1/payments/{id}` : détail du paiement — participants
 * de la mission et back-office (PaymentPolicy::view).
 */
class ShowPaymentController extends Controller
{
    public function __invoke(string $id): PaymentResource
    {
        $payment = Payment::where('id', $id)
            ->with(['payer', 'dispute'])
            ->firstOrFail();

        $this->authorize('view', $payment);

        return new PaymentResource($payment);
    }
}
