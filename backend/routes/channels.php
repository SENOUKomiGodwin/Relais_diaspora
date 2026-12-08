<?php

use App\Models\Mission;
use App\Models\User;
use Illuminate\Support\Facades\Broadcast;

/**
 * Autorisation des canaux privés (Reverb).
 *
 * `mission.{id}` : uniquement le client et l'intervenant de la
 * mission — tout autre utilisateur authentifié est refusé. Le
 * endpoint d'authentification est `POST /api/v1/broadcasting/auth`
 * (Sanctum, jeton Bearer), enregistré via withBroadcasting dans
 * bootstrap/app.php.
 */
Broadcast::channel('mission.{missionId}', function (User $user, string $missionId) {
    return Mission::whereKey($missionId)
        ->where(fn ($query) => $query
            ->where('client_id', $user->id)
            ->orWhere('provider_id', $user->id))
        ->exists();
});
