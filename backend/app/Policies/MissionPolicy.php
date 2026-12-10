<?php

namespace App\Policies;

use App\Models\Mission;
use App\Models\User;

/**
 * Droits par objet sur une mission : réservée à ses deux
 * participants (client et intervenant). Le back-office n'a pas
 * accès au détail (spec J3/J4 : « deux participants uniquement »).
 *
 * Les policies vérifient le DROIT (qui) ; les conditions d'ÉTAT
 * (statut de la mission) sont des règles métier des cas d'usage,
 * qui répondent 409 — jamais 403.
 */
class MissionPolicy
{
    public function view(User $user, Mission $mission): bool
    {
        return $mission->isParticipant($user);
    }

    /** Déclarer une étape : l'intervenant de la mission. */
    public function declareStep(User $user, Mission $mission): bool
    {
        return $user->id === $mission->provider_id;
    }

    /** Générer le code de remise : le client de la mission. */
    public function generateDeliveryCode(User $user, Mission $mission): bool
    {
        return $user->id === $mission->client_id;
    }

    /** Saisir le code de remise : l'intervenant de la mission. */
    public function validateDeliveryCode(User $user, Mission $mission): bool
    {
        return $user->id === $mission->provider_id;
    }

    /** Annuler la mission : le client de la mission. */
    public function cancel(User $user, Mission $mission): bool
    {
        return $user->id === $mission->client_id;
    }

    /** Lire le chat : les deux participants de la mission. */
    public function viewMessages(User $user, Mission $mission): bool
    {
        return $mission->isParticipant($user);
    }

    /** Envoyer un message : les deux participants de la mission. */
    public function sendMessage(User $user, Mission $mission): bool
    {
        return $mission->isParticipant($user);
    }

    /** Demander un jeton d'appel : les deux participants (état vérifié par le cas d'usage → 409). */
    public function startCall(User $user, Mission $mission): bool
    {
        return $mission->isParticipant($user);
    }
}
