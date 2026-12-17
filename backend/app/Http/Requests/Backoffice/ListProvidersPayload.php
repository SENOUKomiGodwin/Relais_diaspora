<?php

namespace App\Http\Requests\Backoffice;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Validation de `GET /api/v1/backoffice/providers` : liste
 * paginée des intervenants, filtrable par statut de validation
 * (défaut `en_attente`).
 */
class ListProvidersPayload extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'validation_status' => [
                'nullable',
                Rule::in(['en_attente', 'valide', 'refuse']),
            ],
        ];
    }
}
