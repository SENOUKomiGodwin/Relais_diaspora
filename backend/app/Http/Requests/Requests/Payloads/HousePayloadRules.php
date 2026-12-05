<?php

namespace App\Http\Requests\Requests\Payloads;

/**
 * Type `maison` : gardiennage d'une maison vide.
 * `details` : period_start et period_end (obligatoires, fin >= début),
 * checks (optionnel, liste de textes courts).
 * `address_private` est obligatoire pour ce type (règle du FormRequest).
 */
class HousePayloadRules extends PayloadRules
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'details.period_start' => ['required', 'date'],
            'details.period_end' => ['required', 'date', 'after_or_equal:details.period_start'],
            'details.checks' => ['nullable', 'array'],
            'details.checks.*' => ['string', 'max:120'],
        ];
    }

    /** @return list<string> */
    public function allowedDetailKeys(): array
    {
        return ['period_start', 'period_end', 'checks'];
    }
}
