<?php

namespace App\Domains\Payment\Domain;

/**
 * Machine à états du paiement : SEUL endroit qui décide si une
 * transition est autorisée. Les cas d'usage la consultent sous
 * verrou `lockForUpdate` ; toute autre transition est refusée en 409.
 *
 * `cloture` n'est atteignable que par la double confirmation OTP
 * (`attente_confirmation → cloture`) ou par la décision d'un
 * responsable sur un litige (`litige → cloture`) — jamais
 * directement (T21).
 */
final class PaymentStateMachine
{
    /** @var array<string, array<string, string>> */
    private const TRANSITIONS = [
        'initie' => [
            'attente_fonds' => 'initiation',
        ],
        'attente_fonds' => [
            'sequestre' => 'funds_received',
            'echoue' => 'failed',
        ],
        'sequestre' => [
            'versement_envoye' => 'client_confirm',
            'litige' => 'dispute',
        ],
        'versement_envoye' => [
            'attente_confirmation' => 'payout_sent',
        ],
        'attente_confirmation' => [
            'cloture' => 'provider_confirm',
            'litige' => 'dispute',
        ],
        'litige' => [
            'cloture' => 'responsable_release',
            'rembourse' => 'responsable_refund',
        ],
    ];

    /**
     * Canal de la transition `from → to`, ou NULL si elle n'existe
     * pas (saut d'étape, retour en arrière, état final…).
     */
    public static function channel(PaymentStatus $from, PaymentStatus $to): ?string
    {
        return self::TRANSITIONS[$from->value][$to->value] ?? null;
    }

    /** Vrai si la transition `from → to` est autorisée. */
    public static function allows(PaymentStatus $from, PaymentStatus $to): bool
    {
        return self::channel($from, $to) !== null;
    }

    /** Vrai si `to` est un état terminal (plus aucune sortie). */
    public static function isFinal(PaymentStatus $status): bool
    {
        return ! isset(self::TRANSITIONS[$status->value]);
    }
}
