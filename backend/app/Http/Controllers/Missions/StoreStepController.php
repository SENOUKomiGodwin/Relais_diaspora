<?php

namespace App\Http\Controllers\Missions;

use App\Domains\Requests\Application\DeclareStep;
use App\Http\Controllers\Controller;
use App\Http\Requests\Missions\StoreStepPayload;
use App\Http\Resources\MissionStepResource;
use App\Models\Mission;
use Illuminate\Http\JsonResponse;

/**
 * `POST /api/v1/missions/{id}/steps` (multipart/form-data) :
 * l'intervenant déclare une étape, avec 0 à 5 preuves images.
 * Toute la règle métier (transition, preuves obligatoires,
 * stockage) est dans le cas d'usage DeclareStep.
 */
class StoreStepController extends Controller
{
    public function __construct(private readonly DeclareStep $declare) {}

    public function __invoke(StoreStepPayload $request, string $id): JsonResponse
    {
        $mission = Mission::where('id', $id)->firstOrFail();

        $this->authorize('declareStep', $mission);

        ['status' => $status, 'note' => $note, 'proofs' => $proofs] = $request->payload();

        $warnings = [];
        $step = $this->declare->handle($mission, $request->user(), $status, $note, $proofs, $warnings);

        $response = (new MissionStepResource($step))->response()->setStatusCode(201);
        if ($warnings !== []) {
            $response->setData(array_merge($response->getData(true), ['warnings' => $warnings]));
        }

        return $response;
    }
}
