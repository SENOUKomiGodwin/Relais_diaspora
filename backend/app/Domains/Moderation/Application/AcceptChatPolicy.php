<?php

namespace App\Domains\Moderation\Application;

use App\Models\User;

/**
 * Cas d'usage : l'utilisateur accepte la politique anti-contournement
 * du chat (POST /me/chat-policy/accept). Idempotent : une nouvelle
 * acceptation met simplement à jour l'horodatage.
 */
class AcceptChatPolicy
{
    public function handle(User $user): User
    {
        $user->forceFill(['chat_policy_accepted_at' => now()])->save();

        return $user;
    }
}
