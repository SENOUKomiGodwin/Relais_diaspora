<?php

namespace App\Http\Requests\Missions;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Validation de `POST /api/v1/missions/{id}/delivery-code/validate`.
 * Le code est une chaîne de 6 chiffres (les zéros initiaux sont
 * significatifs : `digits` et non `integer`).
 */
class ValidateDeliveryCodePayload extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'code' => ['required', 'string', 'regex:/^\d{6}$/'],
        ];
    }
}
