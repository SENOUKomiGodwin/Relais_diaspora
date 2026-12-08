<?php

namespace App\Http\Controllers\Missions;

use App\Domains\Requests\Application\GenerateDeliveryCode;
use App\Http\Controllers\Controller;
use App\Http\Resources\MissionResource;
use App\Models\Mission;
use Illuminate\Http\Request;

/**
 * `POST /api/v1/missions/{id}/delivery-code` : le client génère
 * le code de remise. Le code en clair n'est renvoyé QUE dans
 * cette réponse (`delivery_code`, à côté de `data`) — jamais
 * stocké en clair, journalisé ni rediffusé.
 */
class GenerateDeliveryCodeController extends Controller
{
    public function __construct(private readonly GenerateDeliveryCode $generate) {}

    public function __invoke(Request $request, string $id): MissionResource
    {
        $mission = Mission::where('id', $id)->firstOrFail();

        $this->authorize('generateDeliveryCode', $mission);

        $code = $this->generate->handle($mission, $request->user());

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

        return (new MissionResource($mission))
            ->additional(['delivery_code' => $code]);
    }
}
