<?php

namespace App\Http\Requests\Missions;

use App\Domains\Requests\Domain\MissionStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Validation des filtres de `GET /api/v1/missions` (`status`).
 */
class ListMissionsPayload extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'status' => ['sometimes', Rule::in(MissionStatus::values())],
        ];
    }
}
