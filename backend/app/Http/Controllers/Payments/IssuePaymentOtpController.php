<?php

namespace App\Http\Controllers\Payments;

use App\Domains\Payment\Application\PaymentOtp;
use App\Http\Controllers\Controller;
use App\Models\Payment;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * `POST /api/v1/payments/{id}/otp` : demande l'OTP de
 * confirmation adapté à l'état du paiement — le client en
 * `sequestre` (validation de la remise), l'intervenant en
 * `attente_confirmation` (réception). Le code n'est JAMAIS
 * renvoyé par l'API : en réel il partirait par SMS ; en
 * local/testing il est dans les logs. 409 si l'état
 * n'attend aucune confirmation.
 */
class IssuePaymentOtpController extends Controller
{
    public function __construct(private readonly PaymentOtp $otp) {}

    public function __invoke(Request $request, string $id): JsonResponse
    {
        $payment = Payment::where('id', $id)->firstOrFail();

        $this->authorize('act', $payment);

        $this->otp->issue($payment, $request->user());

        return response()->json(['data' => ['otp_sent' => true]], 202);
    }
}
