<?php

namespace App\Http\Controllers\Missions;

use App\Http\Controllers\Controller;
use App\Http\Resources\MissionResource;
use App\Models\Mission;
use Illuminate\Http\Request;

/** `GET /api/v1/missions/{id}` : lecture par les deux participants. */
class ShowMissionController extends Controller
{
    public function __invoke(Request $request, string $id): MissionResource
    {
        $mission = Mission::with([
            'client',
            'provider',
            'offer.provider',
            'request.client',
            'request.items',
            'request.mission',
            'steps.actor',
            'steps.files',
            'activePayment',
        ])->where('id', $id)->firstOrFail();

        $this->authorize('view', $mission);

        return new MissionResource($mission);
    }
}
