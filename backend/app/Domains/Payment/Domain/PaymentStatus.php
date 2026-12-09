<?php

namespace App\Domains\Payment\Domain;

/**
 * Cycle de vie d'un paiement (`payments.status`, CHECK en base).
 * Le séquestre est simulé : aucun argent réel ne transite.
 */
enum PaymentStatus: string
{
    /** Paiement créé, demande pas encore envoyée au PSP. */
    case Initie = 'initie';

    /** Demande envoyée au simulateur, en attente des fonds. */
    case AttenteFonds = 'attente_fonds';

    /** Fonds reçus (webhook `funds_received`), séquestre actif. */
    case Sequestre = 'sequestre';

    /** Le client a validé la remise (OTP) : versement demandé. */
    case VersementEnvoye = 'versement_envoye';

    /** Versement parti (webhook `payout_sent`), réception à confirmer. */
    case AttenteConfirmation = 'attente_confirmation';

    /** Clôturé : double confirmation OTP ou décision du responsable. */
    case Cloture = 'cloture';

    /** Litige ouvert (client ou intervenant). */
    case Litige = 'litige';

    /** Remboursé sur décision du responsable. */
    case Rembourse = 'rembourse';

    /** Échoué (webhook `failed` ou PSP). */
    case Echoue = 'echoue';

    /** @return list<string> */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
