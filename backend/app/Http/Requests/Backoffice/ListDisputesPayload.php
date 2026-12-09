<?php

namespace App\Http\Requests\Backoffice;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Validation de `GET /api/v1/backoffice/disputes` : liste
 * paginée des litiges, filtrable par statut.
 */
class ListDisputesPayload extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'status' => ['nullable', 'string', Rule::in(['ouvert', 'tranche'])],
        ];
    }
}
