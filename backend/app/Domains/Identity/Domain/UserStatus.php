<?php

namespace App\Domains\Identity\Domain;

/** Cycle de vie d'un compte (`users.status`). */
enum UserStatus: string
{
    case EnAttente = 'en_attente';
    case Actif = 'actif';
    case Restreint = 'restreint';
    case Suspendu = 'suspendu';
}
