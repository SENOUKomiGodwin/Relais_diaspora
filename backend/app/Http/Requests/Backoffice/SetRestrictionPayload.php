<?php

namespace App\Http\Requests\Backoffice;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Validation de `POST /api/v1/backoffice/users/{id}/restriction` :
 * un responsable/admin confirme ou lève une restriction, avec un
 * motif obligatoire (texte libre inspecté par ContactGuard).
 */
class SetRestrictionPayload extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'action' => ['required', 'string', Rule::in(['confirmer', 'lever'])],
            'motif' => ['required', 'string', 'max:500'],
            // Date de fin optionnelle pour `confirmer` ; par défaut
            // now + detection.window_days (cf. SetUserRestriction).
            'until' => ['nullable', 'date'],
        ];
    }
}
