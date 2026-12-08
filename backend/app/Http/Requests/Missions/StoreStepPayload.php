<?php

namespace App\Http\Requests\Missions;

use App\Domains\Requests\Domain\MissionStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Validation\Rule;

/**
 * Validation de `POST /api/v1/missions/{id}/steps` (multipart).
 *
 * `status` = étape VISÉE (la transition réelle est décidée par la
 * machine à états côté serveur — une valeur de l'énumération ne
 * suffit pas, d'où le 409 possible). `proofs` : 0 à 5 images ;
 * le type MIME réel est revérifié à l'ingestion (StoreProofFile)
 * et l'obligation d'au moins une preuve pour `preuve_deposee`
 * est une règle métier (422), pas une règle de formulaire.
 */
class StoreStepPayload extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'status' => ['required', 'string', Rule::in(MissionStatus::values())],
            'note' => ['nullable', 'string', 'max:1000'],
            'proofs' => ['nullable', 'array', 'max:5'],
            'proofs.*' => [
                'file',
                'max:5120',
                'mimetypes:image/jpeg,image/png,image/webp',
            ],
        ];
    }

    /**
     * @return array{status: MissionStatus, note: string|null, proofs: list<UploadedFile>}
     */
    public function payload(): array
    {
        /** @var array{status: string, note?: string|null} $validated */
        $validated = $this->validated();

        /** @var array<int, UploadedFile>|null $proofs */
        $proofs = $this->file('proofs');

        return [
            'status' => MissionStatus::from($validated['status']),
            'note' => $validated['note'] ?? null,
            'proofs' => array_values($proofs ?? []),
        ];
    }
}
