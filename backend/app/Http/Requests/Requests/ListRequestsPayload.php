<?php

namespace App\Http\Requests\Requests;

use App\Domains\Requests\Domain\RequestStatus;
use App\Domains\Requests\Domain\RequestType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Validation des filtres de `GET /api/v1/requests` (`type`, `status`).
 */
class ListRequestsPayload extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'type' => ['sometimes', Rule::in(RequestType::values())],
            'status' => ['sometimes', Rule::in(RequestStatus::values())],
        ];
    }
}
