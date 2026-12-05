<?php

namespace App\Http\Requests\Backoffice;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Validation de `POST /api/v1/backoffice/providers/{id}/validate`.
 */
class ValidateProviderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'approved' => ['required', 'boolean'],
            // Motif de refus, conservé dans `rejection_reason`.
            'reason' => ['nullable', 'string', 'max:1000', 'required_if:approved,false'],
        ];
    }
}
