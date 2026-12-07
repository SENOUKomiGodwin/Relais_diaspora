<?php

namespace App\Http\Requests\Requests;

use App\Domains\Requests\Domain\RequestType;
use App\Http\Requests\Requests\Payloads\PayloadRules;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Validation de `POST /api/v1/requests` (publication d'une demande).
 *
 * - Les champs communs sont des colonnes ; `details` (JSONB) et
 *   `items` sont validés par la classe du type demandé (ADR-002).
 * - `budget_max_xof` est obligatoire pour une course, `address_private`
 *   pour une maison (gardiennage : l'adresse exacte est indispensable).
 * - `status`, `client_id` et `id` ne sont PAS des règles : ils sont
 *   ignorés, jamais lus depuis la requête (le client_id vient de
 *   l'utilisateur authentifié, le statut démarre à `publiee`).
 * - Les clés inconnues de `details`/`items`/`milestones` sont refusées
 *   en 422 par PayloadRules::rejectUnknownKeys (jamais ignorées).
 */
class StoreRequestPayload extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $isCourse = $this->input('type') === RequestType::Course->value;
        $isHouse = $this->input('type') === RequestType::Maison->value;

        return array_merge([
            'type' => ['required', Rule::in(RequestType::values())],
            'title' => ['required', 'string', 'max:120'],
            'description' => ['required', 'string', 'max:5000'],
            'location_public' => ['required', 'string', 'max:120'],
            'address_private' => [
                Rule::requiredIf($isHouse),
                'nullable',
                'string',
                'max:2000',
            ],
            'deadline_at' => ['nullable', 'date', 'after:now'],
            'budget_max_xof' => [
                Rule::requiredIf($isCourse),
                'nullable',
                'integer',
                'min:1',
            ],
            'details' => ['required', 'array'],
        ], PayloadRules::for($this->input('type'))?->rules() ?? []);
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v) {
            PayloadRules::for($this->input('type'))?->rejectUnknownKeys($v);
        });
    }
}
