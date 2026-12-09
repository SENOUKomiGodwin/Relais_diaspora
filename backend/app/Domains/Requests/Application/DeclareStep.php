<?php

namespace App\Domains\Requests\Application;

use App\Domains\Moderation\Application\ContactGuard;
use App\Domains\Requests\Application\Events\MissionStatusChanged;
use App\Domains\Requests\Domain\MissionStateMachine;
use App\Domains\Requests\Domain\MissionStatus;
use App\Models\File;
use App\Models\Mission;
use App\Models\MissionStep;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Cas d'usage : l'intervenant déclare une étape de mission
 * (POST /missions/{id}/steps, multipart).
 *
 * Tout se passe dans UNE transaction avec `lockForUpdate` sur la
 * mission : la machine à états décide si la transition est
 * autorisée (409 sinon), les preuves sont stockées sur le disque
 * privé et l'étape + le changement de statut sont écrits ensemble
 * — jamais l'un sans l'autre. L'événement temps réel n'est diffusé
 * qu'après le commit.
 *
 * J5 : `note` passe par ContactGuard (masquage + journalisation,
 * block → 422) AVANT la transaction : une note bloquante rejette
 * l'étape entière.
 */
class DeclareStep
{
    public function __construct(
        private readonly StoreProofFile $proofs,
        private readonly ContactGuard $guard,
    ) {}

    /**
     * @param  list<UploadedFile>  $uploads
     * @param  array<int, string>|null  $warnings  rempli par
     *                                             référence quand la note a été masquée.
     */
    public function handle(Mission $mission, User $provider, MissionStatus $target, ?string $note, array $uploads, ?array &$warnings = null): MissionStep
    {
        // J5 : la note libre est inspectée avant toute écriture.
        $maskedNote = $note;
        if ($note !== null && trim($note) !== '') {
            $guarded = $this->guard->inspect($provider, $note, 'step_note');
            if ($guarded->blocked) {
                $this->guard->flush($provider);
                throw ValidationException::withMessages([
                    'note' => 'Cette note contient des coordonnées interdites.',
                ]);
            }
            $maskedNote = $guarded->text;
            if ($guarded->wasMasked && $warnings !== null) {
                $warnings[] = 'note : '.implode(', ', $guarded->labels).' masqué(s)';
            }
        }

        $step = DB::transaction(function () use ($mission, $provider, $target, $maskedNote, $uploads) {
            $locked = Mission::whereKey($mission->id)->lockForUpdate()->firstOrFail();

            if (! MissionStateMachine::allowsStep($locked->status, $target)) {
                abort(409, 'Transition de mission non autorisée.');
            }

            if (MissionStateMachine::requiresProof($locked->status, $target) && $uploads === []) {
                throw ValidationException::withMessages([
                    'proofs' => 'Une preuve (photo ou reçu) est obligatoire pour cette étape.',
                ]);
            }

            // Les preuves sont traitées (re-encodage GD, disque
            // privé, ligne `files`) dans la même transaction :
            // une étape sans sa preuve ne peut pas exister.
            $files = array_map(
                fn (UploadedFile $upload) => $this->proofs->handle($upload, $locked, $provider),
                $uploads,
            );

            $step = $locked->steps()->create([
                'status' => $target->value,
                'actor_id' => $provider->id,
                'note' => $maskedNote,
                // Première preuve aussi dans la colonne historique
                // `proof_file_id` du dictionnaire de données.
                'proof_file_id' => $files[0]->id ?? null,
            ]);

            if ($files !== []) {
                /** @var list<string> $ids */
                $ids = array_map(fn (File $file) => $file->id, $files);
                $step->files()->attach($ids);
            }

            $locked->forceFill(['status' => $target->value])->save();

            return $step->load(['actor', 'files']);
        });

        // Rattache les détections à l'étape créée.
        $this->guard->flush($provider, $step->id);

        // Après le commit : la file Redis ne peut pas annoncer un
        // statut qui serait ensuite annulé par un rollback.
        event(new MissionStatusChanged($step, $target->value));

        return $step;
    }
}
