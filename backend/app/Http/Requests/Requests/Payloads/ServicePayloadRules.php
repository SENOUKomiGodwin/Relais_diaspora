<?php

namespace App\Http\Requests\Requests\Payloads;

/**
 * Type `service` : prestation ponctuelle (déménagement, ménage…).
 * `details` : category (obligatoire), appointment_at (optionnel).
 */
class ServicePayloadRules extends PayloadRules
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'details.category' => ['required', 'string', 'max:60'],
            'details.appointment_at' => ['nullable', 'date', 'after:now'],
        ];
    }

    /** @return list<string> */
    public function allowedDetailKeys(): array
    {
        return ['category', 'appointment_at'];
    }
}
