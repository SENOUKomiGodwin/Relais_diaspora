<?php

namespace App\Http\Requests\Requests\Payloads;

/**
 * Type `course` : achat et livraison d'articles.
 * `details` : pickup_place, delivery_place (obligatoires), store_hint.
 * `items` (colonne `request_items`) : au moins une ligne.
 */
class CoursePayloadRules extends PayloadRules
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'items' => ['required', 'array', 'min:1'],
            'items.*.label' => ['required', 'string', 'max:120'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
            'items.*.unit_price_max_xof' => ['nullable', 'integer', 'min:1'],
            'details.pickup_place' => ['required', 'string', 'max:120'],
            'details.delivery_place' => ['required', 'string', 'max:120'],
            'details.store_hint' => ['nullable', 'string', 'max:120'],
        ];
    }

    /** @return list<string> */
    public function allowedDetailKeys(): array
    {
        return ['pickup_place', 'delivery_place', 'store_hint'];
    }

    /** @return list<string> */
    public function allowedItemKeys(): array
    {
        return ['label', 'quantity', 'unit_price_max_xof'];
    }
}
