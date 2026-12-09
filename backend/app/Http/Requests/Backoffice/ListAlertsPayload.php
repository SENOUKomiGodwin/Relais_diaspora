<?php

namespace App\Http\Requests\Backoffice;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Validation de `GET /api/v1/backoffice/alerts` : liste paginée
 * filtrable par `status` et `reason` (query string).
 */
class ListAlertsPayload extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'status' => ['nullable', 'string', Rule::in(['ouverte', 'en_cours', 'traitee'])],
            'reason' => ['nullable', 'string', Rule::in(['contact', 'manager_contact', 'circumvention', 'recidive'])],
        ];
    }
}
