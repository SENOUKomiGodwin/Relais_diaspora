<?php

namespace App\Http\Controllers\Missions;

use App\Domains\Requests\Application\CancelMission;
use App\Http\Controllers\Controller;
use App\Http\Resources\MissionResource;
use App\Models\Mission;
use Illuminate\Http\Request;

/**
 * `POST /api/v1/missions/{id}/cancel` : le client annule une
 * mission encore `attribuee` (409 sinon — règle de la machine
 * à états, pas un problème de droits).
 */
class CancelMissionController extends Controller
{
    public function __construct(private readonly CancelMission $cancel) {}

    public function __invoke(Request $request, string $id): MissionResource
    {
        $mission = Mission::where('id', $id)->firstOrFail();

        $this->authorize('cancel', $mission);

        $this->cancel->handle($mission, $request->user());

        $mission->load([
            'client',
            'provider',
            'offer.provider',
            'request.client',
            'request.items',
            'request.mission',
            'steps.actor',
            'steps.files',
        ]);

        return new MissionResource($mission->fresh());
    }
}
