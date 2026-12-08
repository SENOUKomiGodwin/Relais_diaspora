<?php

namespace App\Policies;

use App\Models\File;
use App\Models\User;

/**
 * Droits par objet sur un fichier privé (`GET /files/{id}`).
 *
 * - fichier rattaché à une mission : les deux participants
 *   seulement (menace T25 — jamais un tiers, jamais le
 *   back-office dans cette version) ;
 * - fichier hors mission (pièce d'identité…) : son auteur
 *   uniquement, en attendant les routes back-office dédiées.
 */
class MissionFilePolicy
{
    public function view(User $user, File $file): bool
    {
        if ($file->mission_id === null) {
            return $file->owner_id === $user->id;
        }

        $mission = $file->mission;

        return $mission !== null && $mission->isParticipant($user);
    }
}
