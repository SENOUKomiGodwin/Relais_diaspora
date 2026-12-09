<?php

namespace App\Domains\Moderation\Application;

use App\Domains\Identity\Domain\UserStatus;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Cas d'usage : un responsable/admin confirme ou lève une
 * restriction utilisateur (POST /backoffice/users/{id}/restriction).
 *
 * - `confirmer` : (re)pose une restriction temporaire — utilisée
 *   pour prolonger une restriction automatique ou restreindre
 *   directement un compte après examen d'une alerte ;
 * - `lever` : rend le compte actif immédiatement (sans attendre
 *   `restricted_until`).
 *
 * La décision est humaine : le moteur ne fait que PROPOSER la
 * restriction automatique à `detection.max_hits`, c'est le
 * back-office qui tranche (spec J5).
 *
 * Chaque action est tracée dans `audit_logs` (ajout seul).
 */
class SetUserRestriction
{
    public function __construct(private readonly ContactGuard $guard) {}

    /**
     * @param  string  $action  `confirmer` ou `lever`
     * @param  string|null  $until  date ISO pour `confirmer`
     *                              (défaut : now + detection.window_days)
     */
    public function handle(User $target, User $actor, string $action, string $motif, ?string $until = null): User
    {
        abort_unless(in_array($action, ['confirmer', 'lever'], true), 422, 'Action invalide : confirmer ou lever.');
        abort_if(trim($motif) === '', 422, 'Le motif est obligatoire.');

        // Le motif est un texte libre : il passe par le moteur.
        $guarded = $this->guard->inspect($actor, $motif, 'profile');
        if ($guarded->blocked) {
            $this->guard->flush($actor);
            throw ValidationException::withMessages([
                'motif' => 'Le motif contient des coordonnées interdites.',
            ]);
        }
        $maskedMotif = $guarded->text;

        $restricted = DB::transaction(function () use ($target, $actor, $action, $maskedMotif, $until) {
            $locked = User::whereKey($target->id)->lockForUpdate()->firstOrFail();

            if ($action === 'lever') {
                abort_unless($locked->status === UserStatus::Restreint, 409, 'Ce compte n\'est pas restreint.');
                $locked->forceFill([
                    'status' => UserStatus::Actif->value,
                    'restricted_until' => null,
                ]);
            } else {
                $locked->forceFill([
                    'status' => UserStatus::Restreint->value,
                    'restricted_until' => $until !== null
                        ? Carbon::parse($until)
                        : now()->addDays(DetectionConfig::windowDays()),
                ]);
            }
            $locked->save();

            DB::table('audit_logs')->insert([
                'actor_id' => $actor->id,
                'action' => $action === 'lever' ? 'user.restriction.lifted' : 'user.restriction.confirmed',
                'subject_type' => 'user',
                'subject_id' => $locked->id,
                'metadata' => json_encode([
                    'motif' => $maskedMotif,
                    'status' => $locked->status->value,
                    'restricted_until' => $locked->restricted_until?->toIso8601String(),
                ]),
                'created_at' => now(),
            ]);

            return $locked;
        });

        $this->guard->flush($actor, $target->id);

        return $restricted;
    }
}
