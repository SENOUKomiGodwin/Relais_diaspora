<?php

namespace App\Domains\Moderation\Domain;

/** Motif d'une alerte back-office (`alerts.reason`, CHECK en base). */
enum AlertReason: string
{
    /** Donnée de contact directe détectée (téléphone, e-mail, lien, réseau). */
    case Contact = 'contact';

    /** Demande du contact du responsable ou de la plateforme. */
    case ManagerContact = 'manager_contact';

    /** Tentative de contournement de la plateforme. */
    case Circumvention = 'circumvention';

    /** Récidive : seuil de détections atteint sur la fenêtre. */
    case Recidive = 'recidive';

    /** J6 — paiement en attente de confirmation au-delà du délai. */
    case Litige = 'litige';
}
