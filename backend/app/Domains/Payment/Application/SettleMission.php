<?php

namespace App\Domains\Payment\Application;

use App\Domains\Requests\Application\Events\MissionStatusChanged;
use App\Domains\Requests\Domain\MissionStateMachine;
use App\Models\Mission;
use App\Models\MissionStep;
use App\Models\Payment;
use Illuminate\Support\Facades\DB;

/**
 * Clôture de la mission après un paiement `cloture` : la mission
 * `livree` passe à `confirmee` par le canal `payment` de
 * MissionStateMachine — le SEUL chemin de cette transition.
 * L'étape `confirmee` (acteur = intervenant) est créée dans la
 * même transaction et l'événement n'est diffusé qu'après commit.
 * Sans effet si la mission n'est pas `livree`.
 */
final class SettleMission
{
    public function handle(Payment $payment): void
    {
        $step = DB::transaction(function () use ($payment) {
            $mission = Mission::whereKey($payment->mission_id)->lockForUpdate()->firstOrFail();

            if (! MissionStateMachine::allowsConfirmation($mission->status)) {
                return null;
            }

            $mission->forceFill([
                'status' => 'confirmee',
                'confirmed_at' => now(),
            ])->save();

            /** @var MissionStep $step */
            $step = $mission->steps()->create([
                'status' => 'confirmee',
                'actor_id' => $payment->mission->provider_id,
            ]);

            return $step;
        });

        if ($step !== null) {
            event(new MissionStatusChanged($step->load(['actor', 'files']), 'confirmee'));
        }
    }
}
