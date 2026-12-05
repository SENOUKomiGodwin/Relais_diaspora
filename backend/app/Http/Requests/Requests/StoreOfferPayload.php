<?php

namespace App\Http\Requests\Requests;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Validation de `POST /api/v1/requests/{id}/offers`.
 * `price_xof` et `delay_hours` sont des entiers strictement positifs
 * (montants en XOF, jamais de flottant — ADR-004).
 * `request_id` et `provider_id` ne sont pas des règles : ils viennent
 * de l'URL et de l'utilisateur authentifié.
 */
class StoreOfferPayload extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'price_xof' => ['required', 'integer', 'min:1'],
            'delay_hours' => ['required', 'integer', 'min:1'],
            'message' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
