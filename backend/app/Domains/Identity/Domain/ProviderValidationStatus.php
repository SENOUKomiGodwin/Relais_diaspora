<?php

namespace App\Domains\Identity\Domain;

/** Décision de validation d'un intervenant (`provider_profiles.validation_status`). */
enum ProviderValidationStatus: string
{
    case EnAttente = 'en_attente';
    case Valide = 'valide';
    case Refuse = 'refuse';
}
