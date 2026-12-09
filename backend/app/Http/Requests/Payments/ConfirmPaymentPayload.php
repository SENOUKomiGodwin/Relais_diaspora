<?php

namespace App\Http\Requests\Payments;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Validation de `POST /api/v1/payments/{id}/confirm` : le code
 * OTP à 6 chiffres reçu pour valider la remise (client) ou
 * confirmer la réception (intervenant). La finalité dépend de
 * l'état du paiement — tranchée par PaymentOtp côté cas d'usage.
 */
class ConfirmPaymentPayload extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'otp' => ['required', 'string', 'regex:/^[0-9]{6}$/'],
        ];
    }
}
