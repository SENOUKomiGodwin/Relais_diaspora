<?php

namespace App\Http\Resources;

use App\Domains\Identity\Domain\UserRole;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Vue de l'utilisateur COURANT (`GET /me`).
 *
 * RÈGLE ABSOLUE : jamais `email` ni `phone` — le front n'en a pas
 * besoin et le test de confidentialité global reste valable sans
 * exception. `validation_status` et `kind` ne sont renseignés que
 * pour un compte `intervenant` (null sinon).
 */
class MeResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var User $user */
        $user = $this->resource;

        $profile = $user->role === UserRole::Intervenant
            ? $user->providerProfile
            : null;

        return [
            'id' => $user->id,
            'pseudo' => $user->pseudo,
            'role' => $user->role->value,
            'status' => $user->status->value,
            'validation_status' => $profile?->validation_status->value,
            'kind' => $profile?->kind->value,
            'chat_policy_accepted' => $user->hasAcceptedChatPolicy(),
            'restricted_until' => $user->restricted_until?->toIso8601String(),
        ];
    }
}
