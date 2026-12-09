<?php

namespace App\Http\Requests\Missions;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Validation de `POST /api/v1/missions/{id}/messages` : un
 * participant envoie un message dans le chat de sa mission.
 * Max 2000 caractères (spec J5). Le contenu est ensuite inspecté
 * par ContactGuard : ce formulaire ne fait que borner la taille.
 */
class StoreMessagePayload extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'body' => ['required', 'string', 'max:2000'],
        ];
    }
}
