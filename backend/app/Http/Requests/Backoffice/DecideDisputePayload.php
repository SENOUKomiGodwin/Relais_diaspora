<?php

namespace App\Http\Requests\Backoffice;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Validation de `POST /api/v1/backoffice/disputes/{id}/decide` :
 * le responsable tranche un litige — `release` (verse au
 * prestataire) ou `refund` (rembourse le client) — avec un
 * commentaire OBLIGATOIRE conservé dans `disputes.comment` et
 * tracé dans `audit_logs`.
 */
class DecideDisputePayload extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'decision' => ['required', 'string', Rule::in(['release', 'refund'])],
            'comment' => ['required', 'string', 'max:2000'],
        ];
    }
}
