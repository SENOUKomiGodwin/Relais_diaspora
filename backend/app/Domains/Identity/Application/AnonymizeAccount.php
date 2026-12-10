<?php

namespace App\Domains\Identity\Application;

use App\Domains\Identity\Domain\UserStatus;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * Cas d'usage : DELETE /me — ANONYMISE le compte de l'appelant
 * (loi togolaise n° 2019-014, droit à l'effacement).
 *
 * - pseudo, e-mail, téléphone remplacés par des valeurs
 *   aléatoires non personnelles (contraintes UNIQUE respectées) ;
 * - mot de passe remplacé par un haché aléatoire → plus aucune
 *   connexion possible ;
 * - OTP effacé, statut `suspendu`, TOUS les jetons Sanctum
 *   révoqués (y compris celui de la requête) ;
 * - le compte RESTE en base : les missions, messages, paiements
 *   et le journal d'écritures (ajout seul) gardent leur
 *   `user_id` — l'historique comptable et contractuel n'est pas
 *   touché (décision documentée dans le dossier de sécurité).
 *
 * Réservé aux comptes `client` et `intervenant` : un responsable
 * ou un admin ne peut pas s'effacer (il administre la
 * plateforme — 403, décision documentée).
 */
class AnonymizeAccount
{
    public function handle(User $user): void
    {
        abort_if(
            $user->role->isBackoffice(),
            403,
            'Un compte back-office ne peut pas être anonymisé.',
        );

        DB::transaction(function () use ($user) {
            // Valeurs DÉTERMINISTES dérivées de l'id : uniques par
            // construction (contraintes UNIQUE), sans aucune donnée
            // personnelle.
            $tag = substr(str_replace('-', '', $user->id), 0, 12);

            $user->forceFill([
                'pseudo' => 'anon-'.$tag,
                'email' => 'anon-'.$user->id.'@anonyme.local',
                'phone' => 'anon-'.$tag,
                'password' => Hash::make(Str::random(40)),
                'otp_hash' => null,
                'otp_expires_at' => null,
                'status' => UserStatus::Suspendu->value,
            ])->save();

            // Révocation de tous les jetons d'API, y compris celui
            // qui authentifie la requête courante.
            $user->tokens()->delete();
        });
    }
}
