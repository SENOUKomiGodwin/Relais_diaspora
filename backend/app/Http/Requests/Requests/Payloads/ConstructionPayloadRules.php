<?php

namespace App\Http\Requests\Requests\Payloads;

/**
 * Type `construction` : suivi de chantier.
 * `details` : work_type (obligatoire), quote_required (booléen),
 * milestones (optionnel, liste d'objets label + amount_xof).
 */
class ConstructionPayloadRules extends PayloadRules
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'details.work_type' => ['required', 'string', 'max:120'],
            'details.quote_required' => ['required', 'boolean'],
            'details.milestones' => ['nullable', 'array'],
            'details.milestones.*.label' => ['required', 'string', 'max:120'],
            'details.milestones.*.amount_xof' => ['required', 'integer', 'min:1'],
        ];
    }

    /** @return list<string> */
    public function allowedDetailKeys(): array
    {
        return ['work_type', 'quote_required', 'milestones'];
    }

    /** @return list<string> */
    public function allowedMilestoneKeys(): array
    {
        return ['label', 'amount_xof'];
    }
}
