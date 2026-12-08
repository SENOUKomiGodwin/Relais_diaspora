<?php

namespace App\Domains\Requests\Application;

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
 */
class DeclareStep
{
    public function __construct(private readonly StoreProofFile $proofs) {}

    /**
     * @param  list<UploadedFile>  $uploads
     */
    public function handle(Mission $mission, User $provider, MissionStatus $target, ?string $note, array $uploads): MissionStep
    {
        $step = DB::transaction(function () use ($mission, $provider, $target, $note, $uploads) {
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
                'note' => $note,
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

        // Après le commit : la file Redis ne peut pas annoncer un
        // statut qui serait ensuite annulé par un rollback.
        event(new MissionStatusChanged($step, $target->value));

        return $step;
    }
}
