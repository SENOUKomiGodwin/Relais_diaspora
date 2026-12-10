<?php

namespace App\Http\Controllers\Webhooks;

use App\Domains\Calls\Application\ProcessLiveKitWebhook;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * `POST /api/v1/webhooks/livekit` : webhook public LiveKit,
 * authentifié par le JWT de l'en-tête `Authorization` (claim
 * `sha256` du corps brut). `room_finished` renseigne
 * `call_sessions.ended_at` ; les autres événements sont
 * acquittés sans effet.
 */
class ProcessLiveKitWebhookController extends Controller
{
    public function __construct(private readonly ProcessLiveKitWebhook $process) {}

    public function __invoke(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->process->handle($request)]);
    }
}
