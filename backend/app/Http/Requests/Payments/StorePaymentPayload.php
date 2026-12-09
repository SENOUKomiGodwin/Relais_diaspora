<?php

namespace App\Http\Requests\Payments;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/**
 * Validation de `POST /api/v1/payments` : le client lance le
 * paiement d'une mission. L'en-tête `Idempotency-Key` est
 * OBLIGATOIRE (422 sinon) — un double clic ou un rejeu réseau
 * renvoie le même paiement sans nouvel effet.
 *
 * Le montant n'est JAMAIS dans le corps : il vient du prix de
 * l'offre retenue, fixé côté serveur.
 */
class StorePaymentPayload extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'mission_id' => ['required', 'uuid'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            $key = $this->header('Idempotency-Key');
            if (! is_string($key) || trim($key) === '' || strlen($key) > 100) {
                $validator->errors()->add(
                    'Idempotency-Key',
                    'L\'en-tête Idempotency-Key est obligatoire (1 à 100 caractères).',
                );
            }
        });
    }
}
