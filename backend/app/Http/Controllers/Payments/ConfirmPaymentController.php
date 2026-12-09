<?php

namespace App\Http\Controllers\Payments;

use App\Domains\Payment\Application\ConfirmPayment;
use App\Http\Controllers\Controller;
use App\Http\Requests\Payments\ConfirmPaymentPayload;
use App\Http\Resources\PaymentResource;
use App\Models\Payment;
use Illuminate\Http\JsonResponse;

/**
 * `POST /api/v1/payments/{id}/confirm` : vérifie l'OTP et
 * applique la transition — `sequestre → versement_envoye`
 * (client, remise validée) ou `attente_confirmation →
 * cloture` (intervenant, réception confirmée). Codes :
 * 422 OTP invalide/expiré, 403 mauvais rôle, 409 mauvais état.
 */
class ConfirmPaymentController extends Controller
{
    public function __construct(private readonly ConfirmPayment $confirm) {}

    public function __invoke(ConfirmPaymentPayload $request, string $id): JsonResponse|PaymentResource
    {
        $payment = Payment::where('id', $id)->firstOrFail();

        $this->authorize('act', $payment);

        $payment = $this->confirm->handle(
            $payment,
            $request->user(),
            $request->validated('otp'),
        );

        return (new PaymentResource($payment->load(['payer', 'dispute'])))->response();
    }
}
