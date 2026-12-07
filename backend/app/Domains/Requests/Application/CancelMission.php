<?php

namespace App\Domains\Requests\Application;

use App\Domains\Requests\Application\Events\MissionStatusChanged;
use App\Domains\Requests\Domain\MissionStateMachine;
use App\Models\Mission;
use App\Models\MissionStep;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Cas d'usage : le client annule sa mission — uniquement depuis
 * `attribuee` (avant que l'intervenant n'ait commencé). Verrou
 * `lockForUpdate`, étape `annulee` dans la même transaction, puis
 * diffusion après commit.
 */
class CancelMission
{
    public function handle(Mission $mission, User $client): MissionStep
    {
        $step = DB::transaction(function () use ($mission, $client) {
            $locked = Mission::whereKey($mission->id)->lockForUpdate()->firstOrFail();

            if (! MissionStateMachine::allowsCancel($locked->status)) {
                abort(409, 'Cette mission ne peut plus être annulée.');
            }

            $locked->forceFill([
                'status' => 'annulee',
                'cancelled_at' => now(),
            ])->save();

            $step = $locked->steps()->create([
                'status' => 'annulee',
                'actor_id' => $client->id,
            ]);

            return $step->load(['actor', 'files']);
        });

        event(new MissionStatusChanged($step, 'annulee'));

        return $step;
    }
}
