<?php

namespace App\Http\Requests\Backoffice;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Validation de `POST /api/v1/backoffice/alerts/{id}/handle` :
 * un responsable/admin fait passer une alerte à `en_cours` ou
 * `traitee`, avec une résolution courte (texte libre inspecté
 * par ContactGuard côté cas d'usage).
 */
class HandleAlertPayload extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'status' => ['required', 'string', Rule::in(['en_cours', 'traitee'])],
            'resolution' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
