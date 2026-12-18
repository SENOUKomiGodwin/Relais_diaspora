<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Vue back-office d'un intervenant dans la liste de validation.
 *
 * RÈGLE ABSOLUE : jamais `email` ni `phone` — la décision de
 * validation n'exige que l'identité publique, le type
 * d'intervenant, le statut et la date d'inscription.
 */
class BackofficeProviderResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var User $user */
        $user = $this->resource;
        $profile = $user->providerProfile;

        return [
            'id' => $user->id,
            'pseudo' => $user->pseudo,
            'role' => $user->role->value,
            'kind' => $profile?->kind->value,
            'validation_status' => $profile?->validation_status->value,
            'created_at' => $user->created_at?->toIso8601String(),
        ];
    }
}
