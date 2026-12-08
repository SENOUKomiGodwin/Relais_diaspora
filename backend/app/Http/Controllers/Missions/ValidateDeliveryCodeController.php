<?php

namespace App\Http\Controllers\Missions;

use App\Domains\Requests\Application\ValidateDeliveryCode;
use App\Http\Controllers\Controller;
use App\Http\Requests\Missions\ValidateDeliveryCodePayload;
use App\Http\Resources\MissionResource;
use App\Models\Mission;

/**
 * `POST /api/v1/missions/{id}/delivery-code/validate` :
 * l'intervenant saisit le code ; en cas de succès la mission
 * passe à `livree`. Codes : 422 code faux/expiré, 429 quota
 * dépassé (code invalidé), 409 mission pas en livraison.
 */
class ValidateDeliveryCodeController extends Controller
{
    public function __construct(private readonly ValidateDeliveryCode $validate) {}

    public function __invoke(ValidateDeliveryCodePayload $request, string $id): MissionResource
    {
        $mission = Mission::where('id', $id)->firstOrFail();

        $this->authorize('validateDeliveryCode', $mission);

        $mission = $this->validate->handle($mission, $request->user(), $request->validated('code'));

        return new MissionResource($mission);
    }
}
