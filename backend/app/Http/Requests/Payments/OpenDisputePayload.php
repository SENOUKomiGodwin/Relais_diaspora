<?php

namespace App\Http\Requests\Payments;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Validation de `POST /api/v1/payments/{id}/dispute` : motif du
 * litige (texte libre, max 2000 caractères — inspecté par
 * ContactGuard : masquage, blocage, journalisation sans
 * conservation de l'original).
 */
class OpenDisputePayload extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'reason' => ['required', 'string', 'max:2000'],
        ];
    }
}
