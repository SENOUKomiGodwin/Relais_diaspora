<?php

namespace App\Policies;

use App\Models\Mission;
use App\Models\User;

/**
 * Droits par objet sur une mission : réservée à ses deux
 * participants (client et intervenant). Le back-office n'a pas
 * accès au détail dans cette version (pas de besoin métier J3).
 */
class MissionPolicy
{
    public function view(User $user, Mission $mission): bool
    {
        return $mission->isParticipant($user);
    }
}
