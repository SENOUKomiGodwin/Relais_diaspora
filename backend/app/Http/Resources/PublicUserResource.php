<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Vue publique d'un utilisateur : `id`, `pseudo`, `role`.
 *
 * RÈGLE ABSOLUE : jamais `email` ni `phone` d'un autre utilisateur —
 * ces champs n'existent volontairement pas dans cette ressource.
 * Un test Pest vérifie qu'ils n'apparaissent dans aucune réponse.
 */
class PublicUserResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var User $user */
        $user = $this->resource;

        return [
            'id' => $user->id,
            'pseudo' => $user->pseudo,
            'role' => $user->role->value,
        ];
    }
}
