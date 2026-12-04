<?php

namespace App\Domains\Identity\Domain;

/** Type d'intervenant (`provider_profiles.kind`). */
enum ProviderKind: string
{
    case Livreur = 'livreur';
    case Prestataire = 'prestataire';
    case Gardien = 'gardien';
}
