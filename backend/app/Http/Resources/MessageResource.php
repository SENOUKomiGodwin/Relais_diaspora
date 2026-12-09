<?php

namespace App\Http\Resources;

use App\Models\Message;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Message du chat de mission. `body` est TOUJOURS la version
 * masquée : le texte original n'existe nulle part. `sender` est
 * la vue publique (id, pseudo, rôle) — jamais de coordonnées.
 */
class MessageResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var Message $message */
        $message = $this->resource;

        return [
            'id' => $message->id,
            'sender' => new PublicUserResource($this->whenLoaded('sender')),
            'body' => $message->body,
            'was_masked' => $message->was_masked,
            'created_at' => $message->created_at?->toIso8601String(),
        ];
    }
}
