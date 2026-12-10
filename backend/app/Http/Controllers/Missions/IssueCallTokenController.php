<?php

namespace App\Http\Controllers\Missions;

use App\Domains\Calls\Application\IssueCallToken;
use App\Http\Controllers\Controller;
use App\Models\Mission;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * `POST /api/v1/missions/{id}/call-token` : jeton d'appel audio
 * LiveKit pour un participant d'une mission active. Réservé aux
 * deux participants (policy `startCall`), limité en débit.
 * Réponse : token, url, room, expires_in — jamais de donnée
 * personnelle dans le jeton (identité = id, nom = pseudonyme).
 */
class IssueCallTokenController extends Controller
{
    public function __construct(private readonly IssueCallToken $issue) {}

    public function __invoke(Request $request, string $id): JsonResponse
    {
        $mission = Mission::where('id', $id)->firstOrFail();
        $this->authorize('startCall', $mission);

        return response()->json(['data' => $this->issue->handle($mission, $request->user())]);
    }
}
