<?php

namespace App\Policies;

use App\Models\Mission;
use App\Models\Payment;
use App\Models\User;

/**
 * Droits sur un paiement : les deux participants de la mission
 * (client payeur, intervenant payé) et le back-office
 * (responsable/admin) pour le suivi et les litiges.
 *
 * Les policies vérifient le DROIT (qui) ; les conditions d'ÉTAT
 * (statut du paiement, OTP, transition autorisée) sont des
 * règles métier des cas d'usage — jamais 403 pour un problème
 * d'état (409/422 à la place).
 */
class PaymentPolicy
{
    /** Détail du paiement : participants + back-office. */
    public function view(User $user, Payment $payment): bool
    {
        return $this->isBackoffice($user) || $payment->mission->isParticipant($user);
    }

    /** Initier un paiement : le client de la mission. */
    public function create(User $user, Mission $mission): bool
    {
        return $user->id === $mission->client_id;
    }

    /** OTP / confirmation / litige / reçu : participants de la mission. */
    public function act(User $user, Payment $payment): bool
    {
        return $this->view($user, $payment);
    }

    private function isBackoffice(User $user): bool
    {
        return in_array($user->role->value, ['responsable', 'admin'], true);
    }
}
